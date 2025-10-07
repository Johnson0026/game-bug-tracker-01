import { auth, db, storage, PLATFORM_COMMISSION } from './firebase-config.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    addDoc, 
    query, 
    where, 
    getDocs, 
    doc, 
    getDoc, 
    updateDoc,
    onSnapshot,
    orderBy 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { 
    ref, 
    uploadBytesResumable, 
    getDownloadURL 
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { bugHashMap, bugQueue, BugSorter } from './dsa-structures.js';

let currentUser = null;
let currentUserData = null;
let allGames = [];
let allBugs = [];

// Check authentication
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'login.html';
        return;
    }

    currentUser = user;
    
    // Get user data
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (!userDoc.exists() || userDoc.data().role !== 'developer') {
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
    loadBugs();
    setupRealTimeListeners();
}

// Load developer's games
async function loadGames() {
    const q = query(collection(db, 'games'), where('uploadedBy', '==', currentUser.uid));
    const querySnapshot = await getDocs(q);
    
    allGames = [];
    querySnapshot.forEach((doc) => {
        allGames.push({ id: doc.id, ...doc.data() });
    });

    displayGames();
    updateStats();
    populateGameFilter();
}

// Display games
function displayGames() {
    const gamesList = document.getElementById('gamesList');
    
    if (allGames.length === 0) {
        gamesList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🎮</div><p>No games uploaded yet</p></div>';
        return;
    }

    gamesList.innerHTML = allGames.map(game => `
        <div class="game-card">
            <div class="game-card-header">
                <h3>${game.title}</h3>
                <span class="game-genre">${game.genre}</span>
            </div>
            <div class="game-card-body">
                <div class="game-bounty">$${game.bounty} per bug</div>
                <p class="game-description">${game.description}</p>
                ${game.uploadMethod === 'link' ? `<p class="game-type"><small>🔗 Link-based game</small></p>` : `<p class="game-type"><small>📁 File upload</small></p>`}
            </div>
            <div class="game-card-footer">
                <button class="btn-view" onclick="viewGameBugs('${game.id}')">View Bugs</button>
                ${game.uploadMethod === 'link' && game.gameUrl ? `<a href="${game.gameUrl}" target="_blank" class="btn-play">Play Game</a>` : ''}
            </div>
        </div>
    `).join('');
}

// Load bugs for developer's games
async function loadBugs() {
    if (allGames.length === 0) return;

    const gameIds = allGames.map(g => g.id);
    const bugsRef = collection(db, 'bugs');
    
    // Clear existing data structures
    bugHashMap.clear();
    bugQueue.clear();

    allBugs = [];
    
    for (const gameId of gameIds) {
        const q = query(bugsRef, where('gameId', '==', gameId));
        const querySnapshot = await getDocs(q);
        
        querySnapshot.forEach((doc) => {
            const bug = { id: doc.id, ...doc.data() };
            allBugs.push(bug);
            
            // DSA: Add to HashMap for O(1) lookup
            bugHashMap.addBug(bug);
            
            // DSA: Add pending bugs to Queue (FIFO)
            if (bug.status === 'pending') {
                bugQueue.enqueue(bug);
            }
        });
    }

    displayBugs();
    displayRecentBugs();
    updateStats();
}

// Display bugs with filters
function displayBugs() {
    const bugsList = document.getElementById('bugsList');
    const gameFilter = document.getElementById('gameFilter').value;
    const statusFilter = document.getElementById('statusFilter').value;
    const severityFilter = document.getElementById('severityFilter').value;

    let filteredBugs = [...allBugs];

    // Apply filters
    if (gameFilter !== 'all') {
        filteredBugs = filteredBugs.filter(bug => bug.gameId === gameFilter);
    }
    if (statusFilter !== 'all') {
        filteredBugs = filteredBugs.filter(bug => bug.status === statusFilter);
    }
    if (severityFilter !== 'all') {
        filteredBugs = filteredBugs.filter(bug => bug.severity === severityFilter);
    }

    // DSA: Sort bugs by severity and date using Merge Sort
    filteredBugs = BugSorter.sortBySeverityAndDate(filteredBugs);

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
                </div>
                <div class="bug-actions">
                    <button class="btn-view" onclick="viewBugDetails('${bug.id}')">View Details</button>
                    ${bug.status === 'pending' ? `
                        <button class="btn-accept" onclick="acceptBug('${bug.id}')">Accept</button>
                        <button class="btn-reject" onclick="rejectBug('${bug.id}')">Reject</button>
                    ` : ''}
                    ${bug.status === 'accepted' ? `
                        <button class="btn-pay" onclick="payTester('${bug.id}')">Pay Tester</button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// Display recent bugs
function displayRecentBugs() {
    const recentBugs = document.getElementById('recentBugs');
    
    // DSA: Get bugs sorted by date
    const sortedBugs = BugSorter.sortByDate([...allBugs]).slice(0, 5);

    if (sortedBugs.length === 0) {
        recentBugs.innerHTML = '<p style="color: var(--gray);">No recent bug reports</p>';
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
                    <span class="badge ${bug.severity}">${bug.severity}</span>
                </div>
            </div>
        `;
    }).join('');
}

// Update statistics
function updateStats() {
    document.getElementById('totalGames').textContent = allGames.length;
    document.getElementById('totalBugs').textContent = allBugs.length;
    
    const pendingBugs = allBugs.filter(b => b.status === 'pending').length;
    document.getElementById('pendingBugs').textContent = pendingBugs;

    const totalPaid = allBugs
        .filter(b => b.status === 'paid')
        .reduce((sum, bug) => {
            const game = allGames.find(g => g.id === bug.gameId);
            return sum + (game ? game.bounty : 0);
        }, 0);
    document.getElementById('totalPaid').textContent = `$${totalPaid.toFixed(2)}`;
}

// Populate game filter
function populateGameFilter() {
    const gameFilter = document.getElementById('gameFilter');
    gameFilter.innerHTML = '<option value="all">All Games</option>' +
        allGames.map(game => `<option value="${game.id}">${game.title}</option>`).join('');
}

// Filter change handlers
document.getElementById('gameFilter').addEventListener('change', displayBugs);
document.getElementById('statusFilter').addEventListener('change', displayBugs);
document.getElementById('severityFilter').addEventListener('change', displayBugs);

// Upload game modal
const uploadGameModal = document.getElementById('uploadGameModal');
const uploadGameBtn = document.getElementById('uploadGameBtn');
const closeModal = uploadGameModal.querySelector('.close');

uploadGameBtn.addEventListener('click', () => {
    // Reset form and ensure correct initial state
    document.getElementById('uploadGameForm').reset();
    
    // Reset upload method to file by default
    document.querySelector('input[name="uploadMethod"][value="file"]').checked = true;
    document.getElementById('fileUploadGroup').style.display = 'block';
    document.getElementById('linkUploadGroup').style.display = 'none';
    document.getElementById('gameFile').required = true;
    document.getElementById('gameLink').required = false;
    
    uploadGameModal.classList.add('show');
});

closeModal.addEventListener('click', () => {
    uploadGameModal.classList.remove('show');
});

// Handle upload method toggle
document.querySelectorAll('input[name="uploadMethod"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
        const fileUploadGroup = document.getElementById('fileUploadGroup');
        const linkUploadGroup = document.getElementById('linkUploadGroup');
        const gameFile = document.getElementById('gameFile');
        const gameLink = document.getElementById('gameLink');
        
        if (e.target.value === 'file') {
            fileUploadGroup.style.display = 'block';
            linkUploadGroup.style.display = 'none';
            gameFile.required = true;
            gameLink.required = false;
        } else {
            fileUploadGroup.style.display = 'none';
            linkUploadGroup.style.display = 'block';
            gameFile.required = false;
            gameLink.required = true;
        }
    });
});

// Upload game form
document.getElementById('uploadGameForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = document.getElementById('gameTitle').value;
    const description = document.getElementById('gameDescription').value;
    const genre = document.getElementById('gameGenre').value;
    const bounty = parseFloat(document.getElementById('gameBounty').value);
    const uploadMethod = document.querySelector('input[name="uploadMethod"]:checked').value;
    
    const file = document.getElementById('gameFile').files[0];
    const gameLink = document.getElementById('gameLink').value;

    // Validate based on upload method
    if (uploadMethod === 'file' && !file) {
        alert('Please select a game file');
        return;
    }
    
    if (uploadMethod === 'link' && !gameLink) {
        alert('Please provide a game link');
        return;
    }

    try {
        let gameData = {
            title,
            description,
            genre,
            bounty,
            uploadedBy: currentUser.uid,
            uploaderName: currentUserData.name,
            createdAt: new Date().toISOString(),
            bugCount: 0,
            uploadMethod
        };

        if (uploadMethod === 'file') {
            // Upload file to Firebase Storage
            const storageRef = ref(storage, `games/${currentUser.uid}/${Date.now()}_${file.name}`);
            const uploadTask = uploadBytesResumable(storageRef, file);

            const uploadProgress = document.getElementById('uploadProgress');
            const progressFill = document.getElementById('progressFill');
            const progressText = document.getElementById('progressText');
            uploadProgress.style.display = 'block';

            uploadTask.on('state_changed',
                (snapshot) => {
                    const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                    progressFill.style.width = progress + '%';
                    progressText.textContent = Math.round(progress) + '%';
                },
                (error) => {
                    console.error('Upload error:', error);
                    alert('Failed to upload game file');
                },
                async () => {
                    const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                    gameData.fileUrl = downloadURL;

                    await addDoc(collection(db, 'games'), gameData);

                    // Reset form and close modal
                    document.getElementById('uploadGameForm').reset();
                    uploadProgress.style.display = 'none';
                    uploadGameModal.classList.remove('show');

                    // Reload games
                    loadGames();
                }
            );
        } else {
            // Use provided link
            gameData.gameUrl = gameLink;
            
            await addDoc(collection(db, 'games'), gameData);

            // Reset form and close modal
            document.getElementById('uploadGameForm').reset();
            uploadGameModal.classList.remove('show');

            // Reload games
            loadGames();
        }
    } catch (error) {
        console.error('Error uploading game:', error);
        alert('Failed to upload game');
    }
});

// Accept bug
window.acceptBug = async function(bugId) {
    try {
        await updateDoc(doc(db, 'bugs', bugId), {
            status: 'accepted',
            acceptedAt: new Date().toISOString()
        });

        // Update local data
        const bug = allBugs.find(b => b.id === bugId);
        if (bug) {
            bug.status = 'accepted';
            bugHashMap.updateBug(bugId, { status: 'accepted' });
            bugQueue.remove(bugId);
        }

        displayBugs();
        updateStats();
    } catch (error) {
        console.error('Error accepting bug:', error);
        alert('Failed to accept bug');
    }
};

// Reject bug
window.rejectBug = async function(bugId) {
    try {
        await updateDoc(doc(db, 'bugs', bugId), {
            status: 'rejected',
            rejectedAt: new Date().toISOString()
        });

        // Update local data
        const bug = allBugs.find(b => b.id === bugId);
        if (bug) {
            bug.status = 'rejected';
            bugHashMap.updateBug(bugId, { status: 'rejected' });
            bugQueue.remove(bugId);
        }

        displayBugs();
        updateStats();
    } catch (error) {
        console.error('Error rejecting bug:', error);
        alert('Failed to reject bug');
    }
};

// Pay tester
window.payTester = async function(bugId) {
    const bug = allBugs.find(b => b.id === bugId);
    if (!bug) return;

    const game = allGames.find(g => g.id === bug.gameId);
    if (!game) return;

    const bounty = game.bounty;
    const commission = bounty * PLATFORM_COMMISSION;
    const testerPayout = bounty - commission;

    if (!confirm(`Pay $${testerPayout.toFixed(2)} to tester? (Platform commission: $${commission.toFixed(2)})`)) {
        return;
    }

    try {
        // Update bug status
        await updateDoc(doc(db, 'bugs', bugId), {
            status: 'paid',
            paidAt: new Date().toISOString(),
            paidAmount: testerPayout
        });

        // Update tester earnings
        const testerDoc = await getDoc(doc(db, 'users', bug.testerId));
        if (testerDoc.exists()) {
            const testerData = testerDoc.data();
            await updateDoc(doc(db, 'users', bug.testerId), {
                earnings: (testerData.earnings || 0) + testerPayout
            });
        }

        // Create payment record
        await addDoc(collection(db, 'payments'), {
            bugId: bugId,
            gameId: bug.gameId,
            developerId: currentUser.uid,
            testerId: bug.testerId,
            amount: bounty,
            testerPayout: testerPayout,
            platformCommission: commission,
            createdAt: new Date().toISOString()
        });

        // Update local data
        bug.status = 'paid';
        bugHashMap.updateBug(bugId, { status: 'paid' });

        displayBugs();
        updateStats();
        alert('Payment processed successfully!');
    } catch (error) {
        console.error('Error processing payment:', error);
        alert('Failed to process payment');
    }
};

// View bug details
window.viewBugDetails = async function(bugId) {
    const bug = bugHashMap.getBugById(bugId);
    if (!bug) return;

    const game = allGames.find(g => g.id === bug.gameId);
    const testerDoc = await getDoc(doc(db, 'users', bug.testerId));
    const testerName = testerDoc.exists() ? testerDoc.data().name : 'Unknown';

    const modal = document.getElementById('bugDetailsModal');
    const content = document.getElementById('bugDetailsContent');

    content.innerHTML = `
        <h2>${bug.title}</h2>
        <div class="bug-badges" style="margin-bottom: 1rem;">
            <span class="badge ${bug.severity}">${bug.severity}</span>
            <span class="badge ${bug.status}">${bug.status}</span>
        </div>
        <div class="game-info">
            <div class="game-info-item">
                <span class="game-info-label">Game:</span>
                <span class="game-info-value">${game ? game.title : 'Unknown'}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Reported by:</span>
                <span class="game-info-value">${testerName}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Date:</span>
                <span class="game-info-value">${new Date(bug.createdAt).toLocaleString()}</span>
            </div>
            <div class="game-info-item">
                <span class="game-info-label">Bounty:</span>
                <span class="game-info-value">$${game ? game.bounty : 0}</span>
            </div>
        </div>
        <h3 style="margin-top: 1.5rem;">Description</h3>
        <p>${bug.description}</p>
        <h3 style="margin-top: 1.5rem;">Steps to Reproduce</h3>
        <div class="bug-steps">${bug.stepsToReproduce}</div>
        ${bug.screenshotUrl ? `
            <h3 style="margin-top: 1.5rem;">Screenshot</h3>
            <img src="${bug.screenshotUrl}" alt="Bug screenshot" class="screenshot-preview">
        ` : ''}
    `;

    modal.classList.add('show');
};

// View game bugs
window.viewGameBugs = function(gameId) {
    document.getElementById('gameFilter').value = gameId;
    document.querySelectorAll('.sidebar-menu a').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.sidebar-menu a')[2].classList.add('active');
    document.querySelectorAll('.dashboard-section').forEach(s => s.classList.remove('active'));
    document.getElementById('bugs').classList.add('active');
    displayBugs();
};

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
    // Listen for new bugs
    const bugsRef = collection(db, 'bugs');
    onSnapshot(bugsRef, () => {
        loadBugs();
    });
}
