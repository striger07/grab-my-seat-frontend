// it is your app's global location memory, 
// loading the list of available cities from your Go backend 
// and remembering which city the user selected across every page.
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

const CityContext = createContext(null);
const POPULAR_CITIES_STORAGE_KEY = 'gms_popular_city_ids_v1';

const normalizeCityList = (rawList) => {
  let storedPopularIds = null;
  try {
    const raw = localStorage.getItem(POPULAR_CITIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) storedPopularIds = parsed.map(String);
    }
  } catch {
    // Ignore storage errors
  }

  return (Array.isArray(rawList) ? rawList : []).map((c) => ({
    ...c,
    is_popular:
      typeof c.is_popular === 'boolean'
        ? c.is_popular
        : storedPopularIds
        ? storedPopularIds.includes(String(c.id))
        : false,
  }));
};

export function CityProvider({ children }) {
  const [cities, setCities] = useState([]); //cities=null then holds the list of available cities fetched from the backend
  const [selectedCity, setSelectedCity] = useState(() => {
    //selected city is saved in localStorage so it persists across page reloads
    const saved = localStorage.getItem('selectedCity');
    return saved ? JSON.parse(saved) : null; //json.parse converts the string back to an object
  });

  const refreshCities = useCallback(() => {
    return api
      .get('/cities')
      .then((res) => {
        const rawList = res.data.cities || res.data || [];
        const list = normalizeCityList(rawList);
        setCities(list);

        // Default to the first popular city (or index 0) if none is saved yet
        if (!localStorage.getItem('selectedCity') && list.length > 0) {
          const defaultCity = list.find((c) => c.is_popular) || list[0];
          setSelectedCity(defaultCity);
          localStorage.setItem('selectedCity', JSON.stringify(defaultCity));
        }
      })
      .catch((err) => console.log('Failed to load cities:', err));
  }, []);

  useEffect(() => {
    refreshCities();
  }, [refreshCities]);

  //selectCity is called when the user selects a city from the dropdown, 
  // it updates the selectedCity state and saves it to localStorage
  const selectCity = (city) => {
    setSelectedCity(city);
    localStorage.setItem('selectedCity', JSON.stringify(city));
  };

  return (
    <CityContext.Provider value={{ cities, selectedCity, selectCity, refreshCities }}>
      {children}
    </CityContext.Provider>
  );
}

export const useCity = () => useContext(CityContext);