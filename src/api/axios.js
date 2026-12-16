import axios from 'axios'
//
const envBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
const resolvedBaseUrl =
    typeof window !== 'undefined' && envBaseUrl.includes('localhost')
        ? envBaseUrl.replace('localhost', window.location.hostname)
        : envBaseUrl || (typeof window !== 'undefined' ? `http://${window.location.hostname}:8080/api/v1` : '');

const api=axios.create({
    baseURL:resolvedBaseUrl, //gets server url from env
    headers:{
        'Content-Type':'application/json',
    },
});
// request interceptor automatically checks localStorage.getitem('token') before every api call
//and attaches authorization:Bearer <token> to the headers
// so protective routes can authenticate automatically
api.interceptors.request.use(
    (config)=>{
        const token=localStorage.getItem('token');
        if (token){ 
            config.headers.Authorization=`Bearer ${token}`;
        }
        return config;
    },
    (error)=>Promise.reject(error)
);

api.interceptors.response.use(
    (response)=>response,
    (error)=>{
        if (error.response?.status===401){
            localStorage.removeItem('token');
        }
        return Promise.reject(error);
    }
);
export default api