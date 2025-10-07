import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    getDocs, 
    doc, 
    getDoc, 
    updateDoc,
    query,
    where
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

let currentUser = null;
let allUsers = [];
let allGames = [];
let allBugs = [];
let allPayments = [];

// Check authentication
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'login.html';
        return;
    }

    currentUser = user;
    
    // Get user data
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (!userDoc.exists() || userDoc.data().role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    // Initialize dashboard
    initDashboard();
});

// Logout handler
document.getElementById('logoutBtn').addEventListener('click', async () => {
    await signOut(auth);
    window.location.href = 'login.html';
});

// Sidebar navigation
document.querySelectorAll('.sidebar-menu a').forEach(link => {
    link.addEventListener('click', (e) => {
        if (link.getAttribute('href') === '#') {
            e.preventDefault();
            const section = link.dataset.section;
            
            // Update active states
            document.querySelectorAll('.sidebar-menu a').forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            document.querySelectorAll('.dashboard-section').forEach(s => s.classList.remove('active'));
            document.getElementById(section).classList.add('active');
        }
    });
});

// Initialize dashboard
async function initDashboard() {
    await loadAllData();
    updateStats();
    displayUsers();
    displayGames();
    displayBugs();
    displayPayments();
}

// Load all data
async function loadAllData() {
    // Load users
    const usersSnapshot = await getDocs(collection(db, 'users'));
    allUsers = [];
    usersSnapshot.forEach((doc) => {
        allUsers.push({ id: doc.id, ...doc.data() });
    });

    // Load games
    const gamesSnapshot = await getDocs(collection(db, 'games'));
    allGames = [];
    gamesSnapshot.forEach((doc) => {
        allGames.push({ id: doc.id, ...doc.data() });
    });

    // Load bugs
    const bugsSnapshot = await getDocs(collection(db, 'bugs'));
    allBugs = [];
    bugsSnapshot.forEach((doc) => {
        allBugs.push({ id: doc.id, ...doc.data() });
    });

    // Load payments
    const paymentsSnapshot = await getDocs(collection(db, 'payments'));
    allPayments = [];
    paymentsSnapshot.forEach((doc) => {
        allPayments.push({ id: doc.id, ...doc.data() });
    });
}

// Update statistics
function updateStats() {
    document.getElementById('totalUsers').textContent = allUsers.length;
    
    const developers = allUsers.filter(u => u.role === 'developer').length;
    document.getElementById('totalDevelopers').textContent = developers;
    
    const testers = allUsers.filter(u => u.role === 'tester').length;
    document.getElementById('totalTesters').textContent = testers;
    
    document.getElementById('totalGames').textContent = allGames.length;
    document.getElementById('totalBugs').textContent = allBugs.length;

    const platformRevenue = allPayments.reduce((sum, p) => sum + (p.platformCommission || 0), 0);
    document.getElementById('platformRevenue').textContent = `$${platformRevenue.toFixed(2)}`;

    // Payment stats
    document.getElementById('totalTransactions').textContent = allPayments.length;
    
    const totalVolume = allPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    document.getElementById('totalVolume').textContent = `$${totalVolume.toFixed(2)}`;
    
    document.getElementById('totalCommission').textContent = `$${platformRevenue.toFixed(2)}`;
}

// Display users
function displayUsers() {
    const usersList = document.getElementById('usersList');
    const roleFilter = document.getElementById('roleFilter').value;
    const statusFilter = document.getElementById('statusFilterUser').value;

    let filteredUsers = [...allUsers];

    // Apply filters
    if (roleFilter !== 'all') {
        filteredUsers = filteredUsers.filter(user => user.role === roleFilter);
    }
    if (statusFilter !== 'all') {
        filteredUsers = filteredUsers.filter(user => (user.status || 'active') === statusFilter);
    }

    if (filteredUsers.length === 0) {
        usersList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">👥</div><p>No users found</p></div>';
        return;
    }

    usersList.innerHTML = filteredUsers.map(user => `
        <div class="user-card">
            <div class="user-info">
                <h3>${user.name}</h3>
                <p>${user.email}</p>
                <p>Role: <strong>${user.role}</strong> | Status: <strong>${user.status || 'active'}</strong></p>
                ${user.role === 'developer' ? `<p>Games: ${user.totalGames || 0} | Paid: $${user.totalPaid || 0}</p>` : ''}
                ${user.role === 'tester' ? `<p>Bugs: ${user.totalBugsSubmitted || 0} | Earnings: $${user.earnings || 0}</p>` : ''}
            </div>
            <div class="user-actions">
                ${(user.status || 'active') === 'active' ? 
                    `<button class="btn-reject" onclick="banUser('${user.id}')">Ban</button>` :
                    `<button class="btn-accept" onclick="unbanUser('${user.id}')">Unban</button>`
                }
                <button class="btn-view" onclick="viewUserDetails('${user.id}')">View Details</button>
            </div>
        </div>
    `).join('');
}

// Display games
function displayGames() {
    const gamesList = document.getElementById('gamesList');

    if (allGames.length === 0) {
        gamesList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🎮</div><p>No games found</p></div>';
        return;
    }

    gamesList.innerHTML = allGames.map(game => {
        const bugCount = allBugs.filter(b => b.gameId === game.id).length;
        return `
            <div class="game-card">
                <div class="game-card-header">
                    <h3>${game.title}</h3>
                    <span class="game-genre">${game.genre}</span>
                </div>
                <div class="game-card-body">
                    <div class="game-bounty">$${game.bounty} per bug</div>
                    <p class="game-description">${game.description}</p>
                    <p style="color: var(--gray); font-size: 0.875rem; margin-top: 0.5rem;">
                        By: ${game.uploaderName} | Bugs: ${bugCount}
                    </p>
                </div>
            </div>
        `;
    }).join('');
}

// Display bugs
function displayBugs() {
    const bugsList = document.getElementById('bugsList');
    const statusFilter = document.getElementById('statusFilter').value;

    let filteredBugs = [...allBugs];

    // Apply status filter
    if (statusFilter !== 'all') {
        filteredBugs = filteredBugs.filter(bug => bug.status === statusFilter);
    }

    // Sort by date (newest first)
    filteredBugs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (filteredBugs.length === 0) {
        bugsList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🐛</div><p>No bug reports found</p></div>';
        return;
    }

    bugsList.innerHTML = filteredBugs.map(bug => {
        const game = allGames.find(g => g.id === bug.gameId);
        return `
            <div class="bug-card ${bug.severity}">
                <div class="bug-header">
                    <div>
                        <h3 class="bug-title">${bug.title}</h3>
                        <p style="color: var(--gray); font-size: 0.875rem;">
                            Game: ${game ? game.title : 'Unknown'} | Tester: ${bug.testerName}
                        </p>
                    </div>
                    <div class="bug-badges">
                        <span class="badge ${bug.severity}">${bug.severity}</span>
                        <span class="badge ${bug.status}">${bug.status}</span>
                    </div>
                </div>
                <p class="bug-description">${bug.description}</p>
                <div class="bug-meta">
                    <span>📅 ${new Date(bug.createdAt).toLocaleDateString()}</span>
                    <span>💰 $${game ? game.bounty : 0}</span>
                </div>
            </div>
        `;
    }).join('');
}

// Display payments
function displayPayments() {
    const paymentsList = document.getElementById('paymentsList');

    if (allPayments.length === 0) {
        paymentsList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💳</div><p>No payments found</p></div>';
        return;
    }

    // Sort by date (newest first)
    const sortedPayments = [...allPayments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    paymentsList.innerHTML = sortedPayments.map(payment => {
        const game = allGames.find(g => g.id === payment.gameId);
        const developer = allUsers.find(u => u.id === payment.developerId);
        const tester = allUsers.find(u => u.id === payment.testerId);
        
        return `
            <div class="payment-card">
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <div>
                        <h4>${game ? game.title : 'Unknown Game'}</h4>
                        <p style="color: var(--gray); font-size: 0.875rem;">
                            Developer: ${developer ? developer.name : 'Unknown'} → Tester: ${tester ? tester.name : 'Unknown'}
                        </p>
                        <p style="color: var(--gray); font-size: 0.75rem;">
                            ${new Date(payment.createdAt).toLocaleString()}
                        </p>
                    </div>
                    <div style="text-align: right;">
                        <p style="font-size: 1.2rem; font-weight: bold; color: var(--success-color);">
                            $${payment.amount ? payment.amount.toFixed(2) : '0.00'}
                        </p>
                        <p style="font-size: 0.875rem; color: var(--gray);">
                            Commission: $${payment.platformCommission ? payment.platformCommission.toFixed(2) : '0.00'}
                        </p>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Filter change handlers
document.getElementById('roleFilter').addEventListener('change', displayUsers);
document.getElementById('statusFilterUser').addEventListener('change', displayUsers);
document.getElementById('statusFilter').addEventListener('change', displayBugs);

// Ban user
window.banUser = async function(userId) {
    if (!confirm('Are you sure you want to ban this user?')) return;

    try {
        await updateDoc(doc(db, 'users', userId), {
            status: 'banned'
        });

        const user = allUsers.find(u => u.id === userId);
        if (user) user.status = 'banned';

        displayUsers();
        alert('User banned successfully');
    } catch (error) {
        console.error('Error banning user:', error);
        alert('Failed to ban user');
    }
};

// Unban user
window.unbanUser = async function(userId) {
    try {
        await updateDoc(doc(db, 'users', userId), {
            status: 'active'
        });

        const user = allUsers.find(u => u.id === userId);
        if (user) user.status = 'active';

        displayUsers();
        alert('User unbanned successfully');
    } catch (error) {
        console.error('Error unbanning user:', error);
        alert('Failed to unban user');
    }
};

// View user details
window.viewUserDetails = function(userId) {
    const user = allUsers.find(u => u.id === userId);
    if (!user) return;

    const modal = document.getElementById('userDetailsModal');
    const content = document.getElementById('userDetailsContent');

    const userGames = allGames.filter(g => g.uploadedBy === userId);
    const userBugs = allBugs.filter(b => b.testerId === userId);

    content.innerHTML = `
        <h2>${user.name}</h2>
        <div class="game-info">
            <div class="game-info-item">
                <span class="game-info-label">Email:</span>
                <span class="game-info-value">${user.email}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Role:</span>
                <span class="game-info-value">${user.role}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Status:</span>
                <span class="game-info-value">${user.status || 'active'}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Joined:</span>
                <span class="game-info-value">${new Date(user.createdAt).toLocaleDateString()}</span>
            </div>
            ${user.role === 'developer' ? `
                <div class="game-info-item">
                    <span class="game-info-label">Company:</span>
                    <span class="game-info-value">${user.company || 'N/A'}</span>
                </div>
                <div class="game-info-item">
                    <span class="game-info-label">Total Games:</span>
                    <span class="game-info-value">${userGames.length}</span>
                </div>
            ` : ''}
            ${user.role === 'tester' ? `
                <div class="game-info-item">
                    <span class="game-info-label">Experience:</span>
                    <span class="game-info-value">${user.experience || 0} years</span>
                </div>
                <div class="game-info-item">
                    <span class="game-info-label">Specialization:</span>
                    <span class="game-info-value">${user.specialization || 'N/A'}</span>
                </div>
                <div class="game-info-item">
                    <span class="game-info-label">Bugs Submitted:</span>
                    <span class="game-info-value">${userBugs.length}</span>
                </div>
                <div class="game-info-item">
                    <span class="game-info-label">Total Earnings:</span>
                    <span class="game-info-value">$${user.earnings || 0}</span>
                </div>
            ` : ''}
        </div>
    `;

    modal.classList.add('show');
};

// Settings form
document.getElementById('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    alert('Settings saved successfully! (Note: This is a demo - settings are not persisted)');
});

// Close modals
document.querySelectorAll('.modal .close').forEach(closeBtn => {
    closeBtn.addEventListener('click', () => {
        closeBtn.closest('.modal').classList.remove('show');
    });
});

window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('show');
    }
});
