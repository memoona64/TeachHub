import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './AuthContext';
import { Button, Card, ToastProvider } from './components/ui';
import Layout from './components/Layout';
import Home from './pages/Home';
import ImportPlan from './pages/ImportPlan';
import Improvements from './pages/Improvements';
import Login from './pages/Login';
import PlaybookEditor from './pages/PlaybookEditor';
import PlaybookVariant from './pages/PlaybookVariant';
import PlaybookView from './pages/PlaybookView';
import Profile from './pages/Profile';
import PullRequestReview from './pages/PullRequestReview';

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

function NotFound() {
  return (
    <Card className="py-12 text-center space-y-4">
      <h1>Page not found</h1>
      <p className="text-[15px] text-[var(--muted)]">
        This page may have moved or is no longer available.
      </p>
      <Link to="/" className="inline-block">
        <Button variant="secondary">Browse playbooks</Button>
      </Link>
    </Card>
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
              path="/playbooks/:id/variants/:prId"
              element={
                <ProtectedRoute>
                  <PlaybookVariant />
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
                  <ImportPlan />
                </ProtectedRoute>
              }
            />
            <Route
              path="/improvements"
              element={
                <ProtectedRoute>
                  <Improvements />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pull-requests/:id"
              element={
                <ProtectedRoute>
                  <PullRequestReview />
                </ProtectedRoute>
              }
            />
            <Route
              path="*"
              element={
                <ProtectedRoute>
                  <NotFound />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
