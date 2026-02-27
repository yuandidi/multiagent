import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Shell } from './components/Shell';
import { TeamPage } from './pages/TeamPage';
import { WorkflowPage } from './pages/WorkflowPage';
import { AppsPage } from './pages/AppsPage';
import { LogsPage } from './pages/LogsPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<TeamPage />} />
          <Route path="workflow" element={<WorkflowPage />} />
          <Route path="apps" element={<AppsPage />} />
          <Route path="logs" element={<LogsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
