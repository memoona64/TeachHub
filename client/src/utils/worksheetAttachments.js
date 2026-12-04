import api from '../api';

export async function uploadQueuedWorksheetFiles(
  playbookId,
  queuedFiles,
  attachmentConfig
) {
  const uploaded = [];
  const failed = [];

  for (const [blockId, file] of Object.entries(queuedFiles)) {
    if (!attachmentConfig?.configured) {
      failed.push({
        blockId,
        file,
        error: attachmentConfig?.error || 'File attachments are not configured.',
      });
      continue;
    }

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('blockId', blockId);
      formData.append('ownContent', 'true');
      const response = await api.post(
        `/playbooks/${playbookId}/attachments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      uploaded.push({
        blockId,
        file,
        attachment: response.data.attachment,
      });
    } catch (error) {
      failed.push({
        blockId,
        file,
        error:
          error.response?.data?.error || 'Unable to attach this worksheet.',
      });
    }
  }

  return { uploaded, failed };
}
