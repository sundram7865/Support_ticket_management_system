import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { GuestOnly, RequireAdmin, RequireAuth } from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import { ActivityPage } from './pages/ActivityPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { EditTicketPage, NewTicketPage } from './pages/TicketFormPages';
import { TicketsPage } from './pages/TicketsPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route index element={<DashboardPage />} />
              <Route path="tickets" element={<TicketsPage />} />
              <Route path="tickets/new" element={<NewTicketPage />} />
              <Route path="tickets/:id" element={<TicketDetailPage />} />
              <Route path="tickets/:id/edit" element={<EditTicketPage />} />
              <Route element={<RequireAdmin />}>
                <Route path="activity" element={<ActivityPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
