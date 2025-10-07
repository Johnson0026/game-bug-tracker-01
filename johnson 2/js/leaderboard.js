import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { 
    collection, 
    getDocs,
    query,
    where
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { TesterHeap } from './dsa-structures.js';

let currentUser = null;

// Check authentication (optional for leaderboard)
onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    loadLeaderboard();
});

// Back button
document.getElementById('backBtn').addEventListener('click', () => {
    if (currentUser) {
        // Redirect based on user role if logged in
        window.history.back();
    } else {
        window.location.href = 'index.html';
    }
});

// Time filter
document.getElementById('timeFilter').addEventListener('change', loadLeaderboard);

// Load leaderboard
async function loadLeaderboard() {
    const timeFilter = document.getElementById('timeFilter').value;
    
    // Get all testers
    const usersQuery = query(collection(db, 'users'), where('role', '==', 'tester'));
    const usersSnapshot = await getDocs(usersQuery);
    
    const testers = [];
    usersSnapshot.forEach((doc) => {
        testers.push({ id: doc.id, ...doc.data() });
    });

    // Get all bugs
    const bugsSnapshot = await getDocs(collection(db, 'bugs'));
    const allBugs = [];
    bugsSnapshot.forEach((doc) => {
        allBugs.push({ id: doc.id, ...doc.data() });
    });

    // Filter bugs by time
    let filteredBugs = allBugs.filter(bug => bug.status === 'accepted' || bug.status === 'paid');
    
    if (timeFilter === 'month') {
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
        filteredBugs = filteredBugs.filter(bug => new Date(bug.createdAt) >= oneMonthAgo);
    } else if (timeFilter === 'week') {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        filteredBugs = filteredBugs.filter(bug => new Date(bug.createdAt) >= oneWeekAgo);
    }

    // Calculate stats for each tester
    const testerStats = testers.map(tester => {
        const testerBugs = filteredBugs.filter(bug => bug.testerId === tester.id);
        
        const bugsBySeverity = {
            critical: testerBugs.filter(b => b.severity === 'critical').length,
            high: testerBugs.filter(b => b.severity === 'high').length,
            medium: testerBugs.filter(b => b.severity === 'medium').length,
            low: testerBugs.filter(b => b.severity === 'low').length
        };

        const totalBugs = testerBugs.length;
        const earnings = testerBugs
            .filter(b => b.status === 'paid')
            .reduce((sum, bug) => sum + (bug.paidAmount || 0), 0);

        return {
            ...tester,
            totalBugs,
            bugsBySeverity,
            earnings
        };
    });

    // Filter out testers with no bugs
    const activeTesterStats = testerStats.filter(t => t.totalBugs > 0);

    // DSA: Use Max-Heap (Priority Queue) to get top testers
    const testerHeap = new TesterHeap();
    activeTesterStats.forEach(tester => {
        testerHeap.insert(tester);
    });

    // Get sorted leaderboard
    const sortedLeaderboard = testerHeap.getSortedLeaderboard();

    // Display podium (top 3)
    displayPodium(sortedLeaderboard);

    // Display full leaderboard
    displayLeaderboardTable(sortedLeaderboard);
}

// Display podium (top 3)
function displayPodium(leaderboard) {
    const positions = ['first', 'second', 'third'];
    
    positions.forEach((position, index) => {
        const nameElement = document.getElementById(`${position}-name`);
        const scoreElement = document.getElementById(`${position}-score`);
        
        if (leaderboard[index]) {
            const tester = leaderboard[index];
            nameElement.textContent = tester.name;
            scoreElement.textContent = `${tester.score} points`;
        } else {
            nameElement.textContent = '-';
            scoreElement.textContent = '0 points';
        }
    });
}

// Display leaderboard table
function displayLeaderboardTable(leaderboard) {
    const tbody = document.getElementById('leaderboardBody');

    if (leaderboard.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem; color: var(--gray);">No data available</td></tr>';
        return;
    }

    tbody.innerHTML = leaderboard.map((tester, index) => {
        const rank = index + 1;
        let rankDisplay = rank;
        
        // Add medal emojis for top 3
        if (rank === 1) rankDisplay = '🥇 1';
        else if (rank === 2) rankDisplay = '🥈 2';
        else if (rank === 3) rankDisplay = '🥉 3';

        return `
            <tr>
                <td><strong>${rankDisplay}</strong></td>
                <td>${tester.name}</td>
                <td>${tester.totalBugs}</td>
                <td>${tester.bugsBySeverity.critical}</td>
                <td>${tester.bugsBySeverity.high}</td>
                <td>${tester.bugsBySeverity.medium}</td>
                <td>${tester.bugsBySeverity.low}</td>
                <td><strong>${tester.score}</strong></td>
                <td style="color: var(--success-color); font-weight: bold;">$${tester.earnings.toFixed(2)}</td>
            </tr>
        `;
    }).join('');
}
