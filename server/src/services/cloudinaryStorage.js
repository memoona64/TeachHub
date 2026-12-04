const cloudinary = require('cloudinary').v2;
const path = require('path');
const crypto = require('crypto');
const Playbook = require('../models/Playbook');
const PullRequest = require('../models/PullRequest');

function getCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function isCloudinaryConfigured() {
  return Boolean(getCredentials());
}

function getClient() {
  const credentials = getCredentials();
  if (!credentials) return null;
  cloudinary.config({
    cloud_name: credentials.cloudName,
    api_key: credentials.apiKey,
    api_secret: credentials.apiSecret,
    secure: true,
  });
  return cloudinary;
}

function collectAttachments(blocks = []) {
  return blocks
    .map((block) => block?.attachment)
    .filter((attachment) => attachment?.publicId);
}

function getResourceType(attachment) {
  return attachment.mime === 'application/pdf' || attachment.mime?.startsWith('image/')
    ? 'image'
    : 'raw';
}

function makePublicId(originalName, resourceType) {
  const extension = path.extname(String(originalName || '')).toLowerCase();
  const basename = path.basename(String(originalName || ''), path.extname(String(originalName || '')));
  const safeBasename = basename
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '') || 'worksheet';
  const safeExtension = extension.replace(/[^a-zA-Z0-9.]/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  const filename = `${safeBasename}_${suffix}${
    resourceType === 'raw' ? safeExtension : ''
  }`;

  if (resourceType === 'raw' && !safeExtension) {
    throw new Error('An original file extension is required for raw uploads.');
  }

  return filename;
}

function uploadBuffer(buffer, options = {}) {
  const client = getClient();
  if (!client) {
    const error = new Error('File attachments are not configured.');
    error.code = 'CLOUDINARY_NOT_CONFIGURED';
    return Promise.reject(error);
  }

  const { mime, originalName, ...uploadOptions } = options;
  const resourceType = getResourceType({ mime });

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: 'teachhub',
        resource_type: resourceType,
        public_id: makePublicId(originalName, resourceType),
        ...uploadOptions,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      }
    );
    stream.on('error', reject);
    stream.end(buffer);
  });
}

async function destroyAttachment(attachment) {
  const client = getClient();
  if (!client) {
    const error = new Error('File attachments are not configured.');
    error.code = 'CLOUDINARY_NOT_CONFIGURED';
    throw error;
  }

  const result = await client.uploader.destroy(attachment.publicId, {
    resource_type: getResourceType(attachment),
    invalidate: true,
  });
  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error('Cloudinary did not confirm the file deletion.');
  }
}

async function deleteUnreferencedAttachments(attachments) {
  const unique = new Map(
    attachments
      .filter((attachment) => attachment?.publicId)
      .map((attachment) => [attachment.publicId, attachment])
  );

  for (const attachment of unique.values()) {
    const [playbookReferences, pullRequestReferences] = await Promise.all([
      Playbook.countDocuments({ 'blocks.attachment.publicId': attachment.publicId }),
      PullRequest.countDocuments({
        'proposedBlocksSnapshot.attachment.publicId': attachment.publicId,
      }),
    ]);
    if (playbookReferences > 0 || pullRequestReferences > 0) continue;

    await destroyAttachment(attachment);
  }
}

module.exports = {
  collectAttachments,
  deleteUnreferencedAttachments,
  destroyAttachment,
  isCloudinaryConfigured,
  uploadBuffer,
};
