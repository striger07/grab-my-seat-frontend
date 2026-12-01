import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import MoviesList from './pages/MoviesList';
import MovieDetails from './pages/MovieDetails';
import TheatreSelection from './pages/TheatreSelection';
import SeatSelection from './pages/SeatSelection';
import Checkout from './pages/Checkout';
import MyBookings from './pages/MyBookings';
import Login from './pages/Login';
import Register from './pages/Register';
import { useAuth } from './context/AuthContext';
import AdminDashboard from './pages/AdminDashboard';

export default function App() {
  const { loading } = useAuth();

  if (loading) {
    return <div className="container" style={{ color: '#6b7280' }}>Loading Grab My Seat...</div>;
  }

  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/movies" element={<MoviesList />} />
          <Route path="/movies/:id" element={<MovieDetails />} />
          <Route path="/movies/:id/showtimes" element={<TheatreSelection />} />
          <Route path="/showtimes/:id/seats" element={<SeatSelection />} />
          <Route path="/checkout/:bookingId" element={<Checkout />} />
          <Route path="/bookings" element={<MyBookings defaultTab="history" />} />
          <Route path="/profile" element={<MyBookings defaultTab="profile" />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}