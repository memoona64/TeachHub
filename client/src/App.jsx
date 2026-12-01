import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './AuthContext';
import { Card, ToastProvider } from './components/ui';
import Layout from './components/Layout';
import Home from './pages/Home';
import Login from './pages/Login';
import PlaybookEditor from './pages/PlaybookEditor';
import PlaybookView from './pages/PlaybookView';

function FullScreenLoader() {
  return (
    <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center p-4">
      <div className="flex items-center gap-2.5 text-sm text-[var(--muted)]">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Loading session...</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function PlaceholderPage({ title, description }) {
  return (
    <div className="space-y-6">
      <h1>{title}</h1>
      <Card>
        <p className="text-[15px] text-[var(--muted)]">{description}</p>
      </Card>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <Login />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Home scope="browse" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-playbooks"
              element={
                <ProtectedRoute>
                  <Home scope="mine" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playbooks/new"
              element={
                <ProtectedRoute>
                  <PlaybookEditor />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playbooks/:id"
              element={
                <ProtectedRoute>
                  <PlaybookView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playbooks/:id/edit"
              element={
                <ProtectedRoute>
                  <PlaybookEditor />
                </ProtectedRoute>
              }
            />
            <Route
              path="/import"
              element={
                <ProtectedRoute>
                  <PlaceholderPage
                    title="Import plan"
                    description="Lesson plan import will be built in a later phase."
                  />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
