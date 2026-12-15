import { useState } from "react";
import {Link,useNavigate} from 'react-router-dom';
import { useAuth } from "../context/AuthContext";

export default function Login(){
    const {login}=useAuth();
    const navigate=useNavigate();
    const [email,setEmail]=useState('');
    const [password,setPassword]=useState('');
    const [error,setError]=useState('');
    const [submitting,setSubmitting]=useState(false);

    const handleSubmit=async(e)=>{
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try{
            await login(email,password);
            navigate('/');
        }
        catch(err){
            setError(err.response?.data?.error || 'Invalid email or password');
        }
        finally{
            setSubmitting(false);
        }
    };
    return (
        <div className="auth-wrapper">
            <div className="card auth-card">
                <h2 style={{marginBottom:'0.35rem'}}> Welcome Back</h2>
                <p style={{color:'#94a3b8',fontSize:'0.9rem',marginBottom:'1.5rem'}}>
                    Sign in to book your next movie experience
                </p>
                {error && <div className="error-banner">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Email Address</label>
                        <input type="email" className="input" placeholder="you@example.com" value={email}
                        onChange={(e)=>setEmail(e.target.value)}required/>
                    </div>
                    <div className="form-group">
                        <label>Password</label>
                        <input type="password" className="input" 
                        placeholder="••••••••" value={password}
                        onChange={(e)=>setPassword(e.target.value)}
                        required/>
                    </div>
                    <button type="submit" className="btn btn-primary" style={{width:'100%',marginTop:'0.5rem'}} 
                    disabled={submitting}>
                        {submitting ? 'Signing in...':'Sign In'}
                    </button>
                </form>
                <p style={{marginTop:'1.25rem',textAlign:'center',fontSize:'0.9rem',color:'#94a3b8'}}>
                    Don&apos;t have an account?{' '}
                    <Link to="/register" style={{color:"#e11d48",fontWeight:600}}>
                    Create one
                    </Link>
                </p>
            </div>
        </div>
    )
}