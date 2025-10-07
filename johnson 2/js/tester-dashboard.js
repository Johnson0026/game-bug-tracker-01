import { auth, db, storage } from './firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    addDoc, 
    query, 
    where, 
    getDocs, 
    doc, 
    getDoc,
    onSnapshot 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { 
    ref, 
    uploadBytesResumable, 
    getDownloadURL 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { bugHashMap, QuickSort } from './dsa-structures.js';

let currentUser = null;
let currentUserData = null;
let allGames = [];
let myBugs = [];

// Check authentication
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'login.html';
        return;
    }

    currentUser = user;
    
    // Get user data
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (!userDoc.exists() || userDoc.data().role !== 'tester') {
        window.location.href = 'login.html';
        return;
    }

    currentUserData = userDoc.data();
    document.getElementById('userName').textContent = currentUserData.name;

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
    loadGames();
    loadMyBugs();
    setupRealTimeListeners();
}

// Load all available games
async function loadGames() {
    const querySnapshot = await getDocs(collection(db, 'games'));
    
    allGames = [];
    querySnapshot.forEach((doc) => {
        allGames.push({ id: doc.id, ...doc.data() });
    });

    displayGames();
}

// Display games with filters
function displayGames() {
    const gamesList = document.getElementById('gamesList');
    const genreFilter = document.getElementById('genreFilter').value;
    const bountyFilter = document.getElementById('bountyFilter').value;

    let filteredGames = [...allGames];

    // Apply genre filter
    if (genreFilter !== 'all') {
        filteredGames = filteredGames.filter(game => game.genre === genreFilter);
    }

    // Apply bounty filter
    if (bountyFilter !== 'all') {
        if (bountyFilter === 'high') {
            filteredGames = filteredGames.filter(game => game.bounty >= 50);
        } else if (bountyFilter === 'medium') {
            filteredGames = filteredGames.filter(game => game.bounty >= 20 && game.bounty < 50);
        } else if (bountyFilter === 'low') {
            filteredGames = filteredGames.filter(game => game.bounty >= 1 && game.bounty < 20);
        }
    }

    // DSA: Sort by bounty using QuickSort
    filteredGames = QuickSort.sortByBounty(filteredGames);

    if (filteredGames.length === 0) {
        gamesList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🎮</div><p>No games found</p></div>';
        return;
    }

    gamesList.innerHTML = filteredGames.map(game => `
        <div class="game-card">
            <div class="game-card-header">
                <h3>${game.title}</h3>
                <span class="game-genre">${game.genre}</span>
            </div>
            <div class="game-card-body">
                <div class="game-bounty">$${game.bounty} per bug</div>
                <p class="game-description">${game.description}</p>
                <p style="color: var(--gray); font-size: 0.875rem; margin-top: 0.5rem;">
                    By: ${game.uploaderName}
                </p>
                ${game.uploadMethod === 'link' ? `<p class="game-type"><small>🔗 Link-based game</small></p>` : `<p class="game-type"><small>📁 File download</small></p>`}
            </div>
            <div class="game-card-footer">
                <button class="btn-view" onclick="viewGameDetails('${game.id}')">View Details</button>
                ${game.uploadMethod === 'link' && game.gameUrl ? `<a href="${game.gameUrl}" target="_blank" class="btn-play">Play Game</a>` : ''}
            </div>
        </div>
    `).join('');
}

// Filter change handlers
document.getElementById('genreFilter').addEventListener('change', displayGames);
document.getElementById('bountyFilter').addEventListener('change', displayGames);

// Load tester's bug reports
async function loadMyBugs() {
    const q = query(collection(db, 'bugs'), where('testerId', '==', currentUser.uid));
    const querySnapshot = await getDocs(q);
    
    bugHashMap.clear();
    myBugs = [];
    
    querySnapshot.forEach((doc) => {
        const bug = { id: doc.id, ...doc.data() };
        myBugs.push(bug);
        bugHashMap.addBug(bug);
    });

    displayMyBugs();
    displayRecentBugs();
    updateStats();
}

// Display my bugs
function displayMyBugs() {
    const myBugsList = document.getElementById('myBugsList');
    const statusFilter = document.getElementById('statusFilter').value;

    let filteredBugs = [...myBugs];

    // Apply status filter
    if (statusFilter !== 'all') {
        filteredBugs = filteredBugs.filter(bug => bug.status === statusFilter);
    }

    // Sort by date (newest first)
    filteredBugs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (filteredBugs.length === 0) {
        myBugsList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🐛</div><p>No bug reports found</p></div>';
        return;
    }

    myBugsList.innerHTML = filteredBugs.map(bug => {
        const game = allGames.find(g => g.id === bug.gameId);
        return `
            <div class="bug-card ${bug.severity}">
                <div class="bug-header">
                    <div>
                        <h3 class="bug-title">${bug.title}</h3>
                        <p style="color: var(--gray); font-size: 0.875rem;">Game: ${game ? game.title : 'Unknown'}</p>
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
                    ${bug.status === 'paid' ? `<span>✅ Paid: $${bug.paidAmount ? bug.paidAmount.toFixed(2) : '0.00'}</span>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// Display recent bugs
function displayRecentBugs() {
    const recentBugs = document.getElementById('recentBugs');
    
    const sortedBugs = [...myBugs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);

    if (sortedBugs.length === 0) {
        recentBugs.innerHTML = '<p style="color: var(--gray);">No bug reports yet</p>';
        return;
    }

    recentBugs.innerHTML = sortedBugs.map(bug => {
        const game = allGames.find(g => g.id === bug.gameId);
        return `
            <div class="bug-card ${bug.severity}" style="margin-bottom: 1rem;">
                <div class="bug-header">
                    <div>
                        <h4 class="bug-title" style="font-size: 1rem;">${bug.title}</h4>
                        <p style="color: var(--gray); font-size: 0.75rem;">${game ? game.title : 'Unknown'}</p>
                    </div>
                    <span class="badge ${bug.status}">${bug.status}</span>
                </div>
            </div>
        `;
    }).join('');
}

// Update statistics
function updateStats() {
    document.getElementById('totalBugsSubmitted').textContent = myBugs.length;
    
    const acceptedBugs = myBugs.filter(b => b.status === 'accepted' || b.status === 'paid').length;
    document.getElementById('acceptedBugs').textContent = acceptedBugs;
    
    const pendingBugs = myBugs.filter(b => b.status === 'pending').length;
    document.getElementById('pendingBugs').textContent = pendingBugs;

    const totalEarnings = myBugs
        .filter(b => b.status === 'paid')
        .reduce((sum, bug) => sum + (bug.paidAmount || 0), 0);
    document.getElementById('totalEarnings').textContent = `$${totalEarnings.toFixed(2)}`;
    document.getElementById('walletBalance').textContent = `$${totalEarnings.toFixed(2)}`;

    displayTransactions();
}

// Display transactions
function displayTransactions() {
    const transactionsList = document.getElementById('transactionsList');
    
    const paidBugs = myBugs.filter(b => b.status === 'paid');

    if (paidBugs.length === 0) {
        transactionsList.innerHTML = '<p style="color: var(--gray);">No transactions yet</p>';
        return;
    }

    transactionsList.innerHTML = paidBugs.map(bug => {
        const game = allGames.find(g => g.id === bug.gameId);
        return `
            <div class="transaction-item">
                <div>
                    <strong>${bug.title}</strong>
                    <p style="color: var(--gray); font-size: 0.875rem;">${game ? game.title : 'Unknown'}</p>
                    <p style="color: var(--gray); font-size: 0.75rem;">${new Date(bug.paidAt).toLocaleString()}</p>
                </div>
                <div class="transaction-amount">+$${bug.paidAmount ? bug.paidAmount.toFixed(2) : '0.00'}</div>
            </div>
        `;
    }).join('');
}

// Filter change handler for my bugs
document.getElementById('statusFilter').addEventListener('change', displayMyBugs);

// View game details modal
window.viewGameDetails = async function(gameId) {
    const game = allGames.find(g => g.id === gameId);
    if (!game) return;

    const modal = document.getElementById('gameDetailsModal');
    const content = document.getElementById('gameDetailsContent');

    content.innerHTML = `
        <h2>${game.title}</h2>
        <span class="game-genre" style="display: inline-block; margin-bottom: 1rem;">${game.genre}</span>
        <div class="game-info">
            <div class="game-info-item">
                <span class="game-info-label">Bounty per Bug:</span>
                <span class="game-info-value" style="color: var(--success-color); font-size: 1.5rem;">$${game.bounty}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Developer:</span>
                <span class="game-info-value">${game.uploaderName}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Uploaded:</span>
                <span class="game-info-value">${new Date(game.createdAt).toLocaleDateString()}</span>
            </div>
        </div>
        <h3 style="margin-top: 1.5rem;">Description</h3>
        <p>${game.description}</p>
        <div style="display: flex; gap: 1rem; margin-top: 2rem;">
            ${game.uploadMethod === 'link' && game.gameUrl ? 
                `<a href="${game.gameUrl}" target="_blank" class="btn-primary" style="flex: 1; text-align: center; text-decoration: none;">Play Game</a>` :
                `<a href="${game.fileUrl}" download class="btn-primary" style="flex: 1; text-align: center; text-decoration: none;">Download Game</a>`
            }
            <button class="btn-secondary" style="flex: 1;" onclick="openSubmitBugModal('${game.id}')">Report Bug</button>
        </div>
    `;

    modal.classList.add('show');
};

// Open submit bug modal
window.openSubmitBugModal = function(gameId) {
    document.getElementById('gameDetailsModal').classList.remove('show');
    document.getElementById('bugGameId').value = gameId;
    document.getElementById('submitBugModal').classList.add('show');
};

// Submit bug form
document.getElementById('submitBugForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const gameId = document.getElementById('bugGameId').value;
    const title = document.getElementById('bugTitle').value;
    const description = document.getElementById('bugDescription').value;
    const steps = document.getElementById('bugSteps').value;
    const severity = document.getElementById('bugSeverity').value;
    const screenshotFile = document.getElementById('bugScreenshot').files[0];

    try {
        let screenshotUrl = null;

        // Upload screenshot if provided
        if (screenshotFile) {
            const storageRef = ref(storage, `bug-screenshots/${currentUser.uid}/${Date.now()}_${screenshotFile.name}`);
            const uploadTask = await uploadBytesResumable(storageRef, screenshotFile);
            screenshotUrl = await getDownloadURL(uploadTask.ref);
        }

        // Create bug report
        const bugData = {
            gameId: gameId,
            testerId: currentUser.uid,
            testerName: currentUserData.name,
            title: title,
            description: description,
            stepsToReproduce: steps,
            severity: severity,
            screenshotUrl: screenshotUrl,
            status: 'pending',
            createdAt: new Date().toISOString()
        };

        await addDoc(collection(db, 'bugs'), bugData);

        // Update tester stats
        await updateDoc(doc(db, 'users', currentUser.uid), {
            totalBugsSubmitted: (currentUserData.totalBugsSubmitted || 0) + 1
        });

        // Reset form and close modal
        document.getElementById('submitBugForm').reset();
        document.getElementById('submitBugModal').classList.remove('show');

        alert('Bug report submitted successfully!');
        loadMyBugs();
    } catch (error) {
        console.error('Error submitting bug:', error);
        alert('Failed to submit bug report');
    }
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

// Setup real-time listeners
function setupRealTimeListeners() {
    // Listen for bug updates
    const bugsRef = query(collection(db, 'bugs'), where('testerId', '==', currentUser.uid));
    onSnapshot(bugsRef, () => {
        loadMyBugs();
    });
}
