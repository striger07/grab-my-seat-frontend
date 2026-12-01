import { useState } from "react";
import { Link,useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function Register(){
    const {register}=useAuth();
    const navigate=useNavigate();
    const [name,setName]=useState('');
    const [email,setEmail]=useState('');
    const [password,setPassword]=useState('');
    const [error,setError]=useState('');
    const [submitting,setSubmitting]=useState(false);
    
    const handleSubmit=async(e)=>{
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try{
            await register(name,email,password);
            navigate('/');
        }
        catch (err){
            setError(err.response?.data?.error || 'Registration Failed');
        }
        finally{
            setSubmitting(false);
        }
    };
    return(
        <div className="auth-wrapper">
            <div className="card auth-card">
                <h2 style={{marginBottom:'0.35rem'}}>Create Account</h2>
                <p style={{color:'#94a3b8',fontSize:'0.9rem',marginBottom:'1.5rem'}}>
                    Join Cinebook to reserve seat in seconds
                </p>
                {error && <div className="error-banner">{error}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Full Name</label>
                        <input type="text" className="input" placeholder="David Sharma" value={name}
                        onChange={(e)=>setName(e.target.value)}required/>
                    </div>
                    <div className="form-group">
                        <label>Email Address</label>
                        <input type="email" className="input" placeholder="you@example.com"
                        value={email} onChange={(e)=>setEmail(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label>Password</label>
                        <input type="password" className="input" placeholder="Minimum 6 characters"
                        value={password} onChange={(e)=>setPassword(e.target.value)} minLength={6}required/>
                    </div>
                    <button type="submit" className="btn btn-primary"
                    style={{width:'100%',marginTop:'0.5rem',}}disabled={submitting}>
                        {submitting?'Creating Account...':'Create Account'}
                    </button>
                </form>
                <p style={{marginTop:'1.25rem',textAlign:'center',fontSize:'0.9rem',color:"#94a3b8"}}>
                    Already have an account?{' '}
                    <Link to='/login' style={{color:'#e11d48',fontWeight:600}}>
                    Sign in</Link>
                </p>
            </div>
        </div>
    );
}