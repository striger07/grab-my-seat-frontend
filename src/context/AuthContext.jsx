//global autnhentication context for the entire app
// It wraps the entire app so any component—from Navbar to SeatSelection and AdminDashboard—can
// check who is logged in, read their role (user vs. admin), or trigger login/logout via the useAuth() hook.
import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); //holds the logged-in user info(id, name, email, role) or null if not logged in
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token'); 
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get('/users/me')
      .then((res) => {
        setUser(res.data.user || res.data);
      })
      .catch(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);
  //login calls the backend api to verify credentials,
  //  and if valid, saves the JWT token and user info in localStorage
  //login calls post /api/v1/auth/login
  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };
  //register calls the backend api to create a new user,
  //  and if successful, saves the JWT token and user info in localStorage
  //register calls post /api/v1/auth/register 
  const register = async (name, email, password) => {
    const res = await api.post('/auth/register', {
      full_name: name,
      email,
      password,
    });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };
  //googleLogin calls the backend api to verify the google id_token,
  //  and if valid, saves the JWT token and user info in localStorage
  //googleLogin calls post /api/v1/auth/google  
  const googleLogin = async (credential) => {
    const res = await api.post('/auth/google', { id_token: credential });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };
  //logout clears the JWT token and user info from localStorage and resets the user state
  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, login, register, googleLogin, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);