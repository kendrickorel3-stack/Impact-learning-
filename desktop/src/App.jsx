import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { Loading } from './components/Shell';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Courses from './pages/Courses';
import Lesson from './pages/Lesson';
import Speak from './pages/Speak';
import Live from './pages/Live';
import Languages from './pages/Languages';

function Gate() {
  const { session } = useAuth();
  if (session === undefined) return <Loading />;
  if (!session) return <Routes><Route path="*" element={<Login />} /></Routes>;
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/courses" element={<Courses />} />
      <Route path="/course/:courseId" element={<Lesson />} />
      <Route path="/course/:courseId/:lessonId" element={<Lesson />} />
      <Route path="/speak" element={<Speak />} />
      <Route path="/live" element={<Live />} />
      <Route path="/languages" element={<Languages />} />
      <Route path="/languages/:language" element={<Languages />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// The installed Windows app runs from file://, where only hash URLs work.
const DESKTOP = typeof window !== 'undefined' && (window.impact?.isDesktop || window.location.protocol === 'file:');

export default function App() {
  const router = DESKTOP
    ? <HashRouter><Gate /></HashRouter>
    : <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '').replace(/^\.$/, '')}><Gate /></BrowserRouter>;
  return <AuthProvider>{router}</AuthProvider>;
}
