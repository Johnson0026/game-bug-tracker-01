import { auth, db } from './firebase-config.js';
import { 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword,
    onAuthStateChanged 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    doc, 
    setDoc, 
    getDoc 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

// Check if user is on signup or login page
const isSignupPage = window.location.pathname.includes('signup');
const isLoginPage = window.location.pathname.includes('login');

// Role selector for signup
if (isSignupPage) {
    const roleButtons = document.querySelectorAll('.role-btn');
    const developerFields = document.getElementById('developerFields');
    const testerFields = document.getElementById('testerFields');
    let selectedRole = 'developer';

    // Check URL parameter for role
    const urlParams = new URLSearchParams(window.location.search);
    const roleParam = urlParams.get('role');
    if (roleParam) {
        selectedRole = roleParam;
        roleButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.role === roleParam);
        });
        if (roleParam === 'tester') {
            developerFields.style.display = 'none';
            testerFields.style.display = 'block';
        }
    }

    roleButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            roleButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedRole = btn.dataset.role;

            if (selectedRole === 'developer') {
                developerFields.style.display = 'block';
                testerFields.style.display = 'none';
            } else {
                developerFields.style.display = 'none';
                testerFields.style.display = 'block';
            }
        });
    });

    // Signup form handler
    const signupForm = document.getElementById('signupForm');
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const errorMessage = document.getElementById('errorMessage');

        // Validate passwords match
        if (password !== confirmPassword) {
            errorMessage.textContent = 'Passwords do not match';
            errorMessage.classList.add('show');
            return;
        }

        try {
            // Create user account
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Prepare user data
            const userData = {
                uid: user.uid,
                name: name,
                email: email,
                role: selectedRole,
                createdAt: new Date().toISOString(),
                status: 'active'
            };

            // Add role-specific data
            if (selectedRole === 'developer') {
                userData.company = document.getElementById('company').value || '';
                userData.totalGames = 0;
                userData.totalPaid = 0;
            } else {
                userData.experience = parseInt(document.getElementById('experience').value) || 0;
                userData.specialization = document.getElementById('specialization').value || '';
                userData.totalBugsSubmitted = 0;
                userData.acceptedBugs = 0;
                userData.earnings = 0;
                userData.bugsBySeverity = {
                    critical: 0,
                    high: 0,
                    medium: 0,
                    low: 0
                };
            }

            // Save user data to Firestore
            await setDoc(doc(db, 'users', user.uid), userData);

            // Redirect to appropriate dashboard
            if (selectedRole === 'developer') {
                window.location.href = 'developer-dashboard.html';
            } else {
                window.location.href = 'tester-dashboard.html';
            }
        } catch (error) {
            console.error('Signup error:', error);
            errorMessage.textContent = error.message;
            errorMessage.classList.add('show');
        }
    });
}

// Login form handler
if (isLoginPage) {
    const loginForm = document.getElementById('loginForm');
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const errorMessage = document.getElementById('errorMessage');

        try {
            // Sign in user
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Get user data to determine role
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            
            if (userDoc.exists()) {
                const userData = userDoc.data();
                
                // Redirect based on role
                if (userData.role === 'developer') {
                    window.location.href = 'developer-dashboard.html';
                } else if (userData.role === 'tester') {
                    window.location.href = 'tester-dashboard.html';
                } else if (userData.role === 'admin') {
                    window.location.href = 'admin-dashboard.html';
                }
            } else {
                errorMessage.textContent = 'User data not found';
                errorMessage.classList.add('show');
            }
        } catch (error) {
            console.error('Login error:', error);
            errorMessage.textContent = 'Invalid email or password';
            errorMessage.classList.add('show');
        }
    });
}

// Check authentication state
onAuthStateChanged(auth, async (user) => {
    // If user is logged in and on auth pages, redirect to dashboard
    if (user && (isSignupPage || isLoginPage)) {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
            const userData = userDoc.data();
            if (userData.role === 'developer') {
                window.location.href = 'developer-dashboard.html';
            } else if (userData.role === 'tester') {
                window.location.href = 'tester-dashboard.html';
            } else if (userData.role === 'admin') {
                window.location.href = 'admin-dashboard.html';
            }
        }
    }
});
