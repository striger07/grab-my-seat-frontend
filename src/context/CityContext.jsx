import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const CityContext = createContext(null);

export function CityProvider({ children }) {
  const [cities, setCities] = useState([]);
  const [selectedCity, setSelectedCity] = useState(() => {
    const saved = localStorage.getItem('selectedCity');
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    api
      .get('/cities')
      .then((res) => {
        const list = res.data.cities || res.data || [];
        setCities(list);

        // Default to the first city if none is saved yet
        if (!selectedCity && list.length > 0) {
          setSelectedCity(list[0]);
          localStorage.setItem('selectedCity', JSON.stringify(list[0]));
        }
      })
      .catch((err) => console.log('Failed to load cities:', err));
  }, []);

  const selectCity = (city) => {
    setSelectedCity(city);
    localStorage.setItem('selectedCity', JSON.stringify(city));
  };

  return (
    <CityContext.Provider value={{ cities, selectedCity, selectCity }}>
      {children}
    </CityContext.Provider>
  );
}

export const useCity = () => useContext(CityContext);