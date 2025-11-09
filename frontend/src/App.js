import React, { useState, useRef, useEffect } from 'react';
import './App.css';
import { Camera, Upload, User, TrendingDown, Calendar, Apple, Zap, Target, Activity } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [userId, setUserId] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [todayMeals, setTodayMeals] = useState([]);
  const [totalCalories, setTotalCalories] = useState(0);
  const [dailyTarget, setDailyTarget] = useState(2000);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [capturedImage, setCapturedImage] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [savingMeal, setSavingMeal] = useState(false);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    height: '',
    weight: '',
    age: '',
    gender: 'male',
    activity_level: 'moderate',
    goal_weight: ''
  });

  useEffect(() => {
    // Load or create user ID
    let storedUserId = localStorage.getItem('vitacal_user_id');
    if (!storedUserId) {
      storedUserId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      localStorage.setItem('vitacal_user_id', storedUserId);
    }
    setUserId(storedUserId);
    loadUserProfile(storedUserId);
  }, []);

  useEffect(() => {
    if (userId && activeTab === 'scan') {
      loadTodayMeals();
    }
  }, [userId, activeTab]);

  const loadUserProfile = async (uid) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/user/profile/${uid}`);
      if (response.ok) {
        const data = await response.json();
        setUserProfile(data);
        setDailyTarget(data.daily_calorie_target || 2000);
      }
    } catch (error) {
      console.log('No profile found yet');
    }
  };

  const loadTodayMeals = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/meals/today/${userId}`);
      if (response.ok) {
        const data = await response.json();
        setTodayMeals(data.meals || []);
        setTotalCalories(data.total_calories || 0);
        setDailyTarget(data.daily_target || 2000);
      }
    } catch (error) {
      console.error('Error loading meals:', error);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch(`${BACKEND_URL}/api/user/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...profileForm,
          user_id: userId,
          height: parseFloat(profileForm.height),
          weight: parseFloat(profileForm.weight),
          age: parseInt(profileForm.age),
          goal_weight: parseFloat(profileForm.goal_weight)
        })
      });

      if (response.ok) {
        const data = await response.json();
        alert(`Profile saved! Your daily calorie target is ${data.daily_calorie_target} calories.`);
        loadUserProfile(userId);
        setActiveTab('scan');
      }
    } catch (error) {
      alert('Error saving profile: ' + error.message);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: 1280, height: 720 }
      });
      setCameraStream(stream);
      setShowCamera(true);
      
      // Wait for video element to be available
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      alert('Camera access denied. Please use the upload option.');
      console.error('Camera error:', error);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setShowCamera(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      const imageData = canvas.toDataURL('image/jpeg', 0.8);
      setCapturedImage(imageData);
      stopCamera();
      analyzeImage(imageData);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedImage(reader.result);
        analyzeImage(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeImage = async (imageBase64) => {
    setAnalyzing(true);
    setAnalysisResult(null);
    
    try {
      const response = await fetch(`${BACKEND_URL}/api/analyze-food`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_base64: imageBase64,
          user_id: userId
        })
      });

      if (response.ok) {
        const data = await response.json();
        setAnalysisResult(data.prediction);
      } else {
        alert('Failed to analyze image');
      }
    } catch (error) {
      alert('Error analyzing image: ' + error.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const saveMeal = async () => {
    if (!analysisResult || !capturedImage) return;
    
    setSavingMeal(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/meals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          food_name: analysisResult.food_name,
          calories: analysisResult.calories,
          portion: analysisResult.portion_size,
          image_base64: capturedImage
        })
      });

      if (response.ok) {
        alert('Meal saved successfully!');
        setCapturedImage(null);
        setAnalysisResult(null);
        loadTodayMeals();
      }
    } catch (error) {
      alert('Error saving meal: ' + error.message);
    } finally {
      setSavingMeal(false);
    }
  };

  const resetScan = () => {
    setCapturedImage(null);
    setAnalysisResult(null);
    stopCamera();
  };

  const progress = dailyTarget > 0 ? Math.min((totalCalories / dailyTarget) * 100, 100) : 0;
  const remaining = dailyTarget - totalCalories;

  return (
    <div className="app">
      {/* Hero Section */}
      {activeTab === 'home' && (
        <section className="hero-section">
          <div className="hero-content">
            {/* <div className="hero-badge">Powered by AI Technology</div> */}
            <h1 className="hero-title">
              <span className="gradient-text">VitaCal</span>
            </h1>
            <p className="hero-subtitle">Scan Smart. Eat Right.</p>
            <p className="hero-description">
              Transform your meals into nutritional insights with AI-powered food recognition.
              Track calories, reach your goals, and live healthier.
            </p>
            <div className="hero-buttons">
              <button className="btn-primary" onClick={() => setActiveTab('profile')}>
                <User size={20} />
                Get Started
              </button>
              <button className="btn-secondary" onClick={() => setActiveTab('scan')}>
                <Camera size={20} />
                Scan Food
              </button>
            </div>
          </div>

          {/* How It Works */}
          <div className="how-it-works">
            <h2 className="section-title">How VitaCal Works</h2>
            <div className="features-grid">
              <div className="feature-card">
                <div className="feature-icon">
                  <Camera size={32} />
                </div>
                <h3 className="feature-title">1. Capture Your Meal</h3>
                <p className="feature-description">
                  Take a photo of your food or upload an existing image from your gallery
                </p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">
                  <Zap size={32} />
                </div>
                <h3 className="feature-title">2. AI Analysis</h3>
                <p className="feature-description">
                  Our ML model instantly identifies food and estimates calories
                </p>
              </div>
              <div className="feature-card">
                <div className="feature-icon">
                  <Activity size={32} />
                </div>
                <h3 className="feature-title">3. Track Progress</h3>
                <p className="feature-description">
                  Monitor your daily intake and reach your health goals
                </p>
              </div>
            </div>
          </div>

          {/* Mission Section */}
          <div className="mission-section">
            <div className="mission-content">
              <h2 className="section-title">Our Mission</h2>
              <p className="mission-text">
                VitaCal empowers individuals to make informed dietary choices through cutting-edge
                machine learning technology. We believe healthy eating should be simple, accessible,
                and data-driven. Our platform combines computer vision with nutritional science to
                provide instant, accurate calorie insights.
              </p>
              <div className="mission-stats">
                <div className="stat-item">
                  <div className="stat-value">15+</div>
                  <div className="stat-label">Food Categories</div>
                </div>
                <div className="stat-item">
                  <div className="stat-value">98%</div>
                  <div className="stat-label">Accuracy Rate</div>
                </div>
                <div className="stat-item">
                  <div className="stat-value">Instant</div>
                  <div className="stat-label">Analysis Time</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="tab-content">
          <div className="profile-container">
            <div className="profile-header">
              <Target size={48} className="profile-icon" />
              <h2 className="profile-title">Set Your Health Goals</h2>
              <p className="profile-subtitle">
                Tell us about yourself to calculate your personalized daily calorie target
              </p>
            </div>

            <form onSubmit={handleProfileSubmit} className="profile-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Height (cm)</label>
                  <input
                    type="number"
                    value={profileForm.height}
                    onChange={(e) => setProfileForm({...profileForm, height: e.target.value})}
                    required
                    placeholder="170"
                  />
                </div>
                <div className="form-group">
                  <label>Current Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={profileForm.weight}
                    onChange={(e) => setProfileForm({...profileForm, weight: e.target.value})}
                    required
                    placeholder="70"
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Age</label>
                  <input
                    type="number"
                    value={profileForm.age}
                    onChange={(e) => setProfileForm({...profileForm, age: e.target.value})}
                    required
                    placeholder="25"
                  />
                </div>
                <div className="form-group">
                  <label>Gender</label>
                  <select
                    value={profileForm.gender}
                    onChange={(e) => setProfileForm({...profileForm, gender: e.target.value})}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Activity Level</label>
                <select
                  value={profileForm.activity_level}
                  onChange={(e) => setProfileForm({...profileForm, activity_level: e.target.value})}
                >
                  <option value="sedentary">Sedentary (little or no exercise)</option>
                  <option value="light">Light (exercise 1-3 days/week)</option>
                  <option value="moderate">Moderate (exercise 3-5 days/week)</option>
                  <option value="active">Active (exercise 6-7 days/week)</option>
                  <option value="very_active">Very Active (intense exercise daily)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Goal Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={profileForm.goal_weight}
                  onChange={(e) => setProfileForm({...profileForm, goal_weight: e.target.value})}
                  required
                  placeholder="65"
                />
              </div>

              <button type="submit" className="btn-primary">
                Calculate My Target
              </button>
            </form>

            {userProfile && (
              <div className="profile-summary">
                <h3>Your Daily Calorie Target</h3>
                <div className="target-display">{dailyTarget} calories</div>
                <p className="target-note">
                  Based on your profile, this is your recommended daily intake to reach your goal weight.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scan Tab */}
      {activeTab === 'scan' && (
        <div className="tab-content">
          <div className="scan-container">
            {!userProfile && (
              <div className="alert-box">
                <Target size={24} />
                <div>
                  <strong>Set up your profile first!</strong>
                  <p>Calculate your daily calorie target to get started.</p>
                </div>
                <button className="btn-secondary" onClick={() => setActiveTab('profile')}>
                  Set Profile
                </button>
              </div>
            )}

            {/* Today's Progress */}
            <div className="progress-card">
              <div className="progress-header">
                <h3>Today's Calorie Intake</h3>
                <div className="progress-badge">{totalCalories} / {dailyTarget} cal</div>
              </div>
              <div className="progress-bar-container">
                <div className="progress-bar" style={{ width: `${progress}%` }}></div>
              </div>
              <div className="progress-footer">
                <span className={remaining >= 0 ? 'remaining-positive' : 'remaining-negative'}>
                  {remaining >= 0 ? `${remaining} cal remaining` : `${Math.abs(remaining)} cal over`}
                </span>
                <span>{progress.toFixed(0)}%</span>
              </div>
            </div>

            {/* Scan Controls */}
            {!capturedImage && !showCamera && (
              <div className="scan-controls">
                <button className="btn-primary btn-large" onClick={startCamera}>
                  <Camera size={24} />
                  Take Photo
                </button>
                <button className="btn-secondary btn-large" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={24} />
                  Upload Image
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                />
              </div>
            )}

            {/* Camera View - Always render video, use display:none */}
            <div style={{ display: showCamera ? 'block' : 'none' }}>
              <div className="camera-container">
                <video ref={videoRef} autoPlay playsInline className="camera-video"></video>
                <div className="camera-controls">
                  <button className="btn-primary" onClick={capturePhoto}>
                    Capture
                  </button>
                  <button className="btn-secondary" onClick={stopCamera}>
                    Cancel
                  </button>
                </div>
              </div>
            </div>
            <canvas ref={canvasRef} style={{ display: 'none' }}></canvas>

            {/* Analysis Result */}
            {capturedImage && (
              <div className="analysis-container">
                <img src={capturedImage} alt="Captured food" className="captured-image" />
                
                {analyzing && (
                  <div className="analyzing-overlay">
                    <div className="spinner"></div>
                    <p>Analyzing your meal...</p>
                  </div>
                )}

                {analysisResult && (
                  <div className="result-card">
                    <h3 className="result-title">{analysisResult.food_name}</h3>
                    <div className="result-calories">{analysisResult.calories} calories</div>
                    <div className="result-details">
                      <div className="detail-item">
                        <span className="detail-label">Portion:</span>
                        <span className="detail-value">{analysisResult.portion_size}</span>
                      </div>
                      <div className="detail-item">
                        <span className="detail-label">Confidence:</span>
                        <span className="detail-value">{(analysisResult.confidence * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                    
                    {analysisResult.nutritional_info && (
                      <div className="nutrition-grid">
                        <div className="nutrition-item">
                          <div className="nutrition-label">Protein</div>
                          <div className="nutrition-value">{analysisResult.nutritional_info.protein}g</div>
                        </div>
                        <div className="nutrition-item">
                          <div className="nutrition-label">Carbs</div>
                          <div className="nutrition-value">{analysisResult.nutritional_info.carbohydrates}g</div>
                        </div>
                        <div className="nutrition-item">
                          <div className="nutrition-label">Fat</div>
                          <div className="nutrition-value">{analysisResult.nutritional_info.fat}g</div>
                        </div>
                      </div>
                    )}

                    <div className="result-actions">
                      <button className="btn-primary" onClick={saveMeal} disabled={savingMeal}>
                        {savingMeal ? 'Saving...' : 'Save Meal'}
                      </button>
                      <button className="btn-secondary" onClick={resetScan}>
                        Scan Another
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Today's Meals */}
            {todayMeals.length > 0 && (
              <div className="meals-history">
                <h3 className="meals-title">
                  <Calendar size={20} />
                  Today's Meals
                </h3>
                <div className="meals-list">
                  {todayMeals.map((meal, index) => (
                    <div key={index} className="meal-item">
                      <img src={meal.image_base64} alt={meal.food_name} className="meal-thumb" />
                      <div className="meal-info">
                        <div className="meal-name">{meal.food_name}</div>
                        <div className="meal-portion">{meal.portion}</div>
                      </div>
                      <div className="meal-calories">{meal.calories} cal</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        <button
          className={`nav-item ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          <Apple size={24} />
          <span>Home</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <User size={24} />
          <span>Profile</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'scan' ? 'active' : ''}`}
          onClick={() => setActiveTab('scan')}
        >
          <Camera size={24} />
          <span>Scan</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
