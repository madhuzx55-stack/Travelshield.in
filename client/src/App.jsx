import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider, LiveProvider, LocationProvider, ThemeProvider, useAuth, useTheme } from './lib/store'
import Shell from './components/Shell'
import { Spinner } from './components/ui'
import Login from './pages/Login'
import Register from './pages/Register'
import CompleteVerification from './pages/CompleteVerification'
import Overview from './pages/Overview'

const PlanTrip = lazy(() => import('./pages/PlanTrip'))
const Identity = lazy(() => import('./pages/Identity'))
const Incidents = lazy(() => import('./pages/Incidents'))
const Nearby = lazy(() => import('./pages/Nearby'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Profile = lazy(() => import('./pages/Profile'))
const PublicVerify = lazy(() => import('./pages/PublicVerify'))
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'))
const AdminIncidents = lazy(() => import('./pages/admin/AdminIncidents'))
const Tourists = lazy(() => import('./pages/admin/Tourists'))
const Zones = lazy(() => import('./pages/admin/Zones'))
const GpsRecords = lazy(() => import('./pages/admin/GpsRecords'))
const Reports = lazy(() => import('./pages/admin/Reports'))

const Loading = () => <div className="grid min-h-[50vh] place-items-center text-muted"><Spinner className="size-6" /></div>

function RequireAuth({ children, admin }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="grid min-h-dvh place-items-center text-muted"><Spinner className="size-6" /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (user.role === 'tourist' && !user.kycVerified) return <Navigate to="/complete-verification" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/app" replace />
  if (!admin && user.role === 'admin' && loc.pathname === '/app') return <Navigate to="/app/admin" replace />
  return children
}

function Home() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={user.role === 'admin' ? '/app/admin' : '/app'} replace />
}

function Themed() {
  const { theme } = useTheme()
  return <Toaster theme={theme} position="top-right" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }} />
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <LiveProvider>
            <LocationProvider>
              <Themed />
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/complete-verification" element={<CompleteVerification />} />
                  <Route path="/verify/:tid" element={<PublicVerify />} />
                  <Route path="/app" element={<RequireAuth><Shell /></RequireAuth>}>
                    <Route index element={<Overview />} />
                    <Route path="plan" element={<PlanTrip />} />
                    <Route path="identity" element={<Identity />} />
                    <Route path="incidents" element={<Incidents />} />
                    <Route path="nearby" element={<Nearby />} />
                    <Route path="notifications" element={<Notifications />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="admin" element={<RequireAuth admin><AdminOverview /></RequireAuth>} />
                    <Route path="admin/incidents" element={<RequireAuth admin><AdminIncidents /></RequireAuth>} />
                    <Route path="admin/tourists" element={<RequireAuth admin><Tourists /></RequireAuth>} />
                    <Route path="admin/zones" element={<RequireAuth admin><Zones /></RequireAuth>} />
                    <Route path="admin/gps" element={<RequireAuth admin><GpsRecords /></RequireAuth>} />
                    <Route path="admin/reports" element={<RequireAuth admin><Reports /></RequireAuth>} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </LocationProvider>
          </LiveProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}
