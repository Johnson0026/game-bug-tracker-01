// ==========================================
// DATA STRUCTURES & ALGORITHMS IMPLEMENTATION
// ==========================================

// 1. HASHMAP IMPLEMENTATION FOR QUICK BUG LOOKUP
// Used to store and retrieve bugs quickly by gameId, testerId, and severity
export class BugHashMap {
    constructor() {
        this.byGame = new Map();      // gameId -> bugs[]
        this.byTester = new Map();    // testerId -> bugs[]
        this.bySeverity = new Map();  // severity -> bugs[]
        this.byId = new Map();        // bugId -> bug
    }

    // Add bug to all hash maps
    addBug(bug) {
        // Store by ID
        this.byId.set(bug.id, bug);

        // Store by game
        if (!this.byGame.has(bug.gameId)) {
            this.byGame.set(bug.gameId, []);
        }
        this.byGame.get(bug.gameId).push(bug);

        // Store by tester
        if (!this.byTester.has(bug.testerId)) {
            this.byTester.set(bug.testerId, []);
        }
        this.byTester.get(bug.testerId).push(bug);

        // Store by severity
        if (!this.bySeverity.has(bug.severity)) {
            this.bySeverity.set(bug.severity, []);
        }
        this.bySeverity.get(bug.severity).push(bug);
    }

    // Get bugs by game ID - O(1) lookup
    getBugsByGame(gameId) {
        return this.byGame.get(gameId) || [];
    }

    // Get bugs by tester ID - O(1) lookup
    getBugsByTester(testerId) {
        return this.byTester.get(testerId) || [];
    }

    // Get bugs by severity - O(1) lookup
    getBugsBySeverity(severity) {
        return this.bySeverity.get(severity) || [];
    }

    // Get bug by ID - O(1) lookup
    getBugById(bugId) {
        return this.byId.get(bugId);
    }

    // Update bug status
    updateBug(bugId, updates) {
        const bug = this.byId.get(bugId);
        if (bug) {
            Object.assign(bug, updates);
        }
    }

    // Clear all data
    clear() {
        this.byGame.clear();
        this.byTester.clear();
        this.bySeverity.clear();
        this.byId.clear();
    }
}

// 2. PRIORITY QUEUE (MIN-HEAP) FOR LEADERBOARD
// Used to efficiently rank testers based on bug count and severity
export class TesterHeap {
    constructor() {
        this.heap = [];
    }

    // Calculate score based on bugs and severity
    calculateScore(tester) {
        const severityWeights = {
            critical: 10,
            high: 5,
            medium: 3,
            low: 1
        };

        let score = 0;
        if (tester.bugsBySeverity) {
            score += (tester.bugsBySeverity.critical || 0) * severityWeights.critical;
            score += (tester.bugsBySeverity.high || 0) * severityWeights.high;
            score += (tester.bugsBySeverity.medium || 0) * severityWeights.medium;
            score += (tester.bugsBySeverity.low || 0) * severityWeights.low;
        }
        return score;
    }

    // Add tester to heap
    insert(tester) {
        tester.score = this.calculateScore(tester);
        this.heap.push(tester);
        this.heapifyUp(this.heap.length - 1);
    }

    // Heapify up (for max-heap, we want highest scores at top)
    heapifyUp(index) {
        if (index === 0) return;

        const parentIndex = Math.floor((index - 1) / 2);
        if (this.heap[index].score > this.heap[parentIndex].score) {
            [this.heap[index], this.heap[parentIndex]] = [this.heap[parentIndex], this.heap[index]];
            this.heapifyUp(parentIndex);
        }
    }

    // Extract max (top tester)
    extractMax() {
        if (this.heap.length === 0) return null;
        if (this.heap.length === 1) return this.heap.pop();

        const max = this.heap[0];
        this.heap[0] = this.heap.pop();
        this.heapifyDown(0);
        return max;
    }

    // Heapify down
    heapifyDown(index) {
        const leftChild = 2 * index + 1;
        const rightChild = 2 * index + 2;
        let largest = index;

        if (leftChild < this.heap.length && this.heap[leftChild].score > this.heap[largest].score) {
            largest = leftChild;
        }

        if (rightChild < this.heap.length && this.heap[rightChild].score > this.heap[largest].score) {
            largest = rightChild;
        }

        if (largest !== index) {
            [this.heap[index], this.heap[largest]] = [this.heap[largest], this.heap[index]];
            this.heapifyDown(largest);
        }
    }

    // Get sorted leaderboard (highest to lowest)
    getSortedLeaderboard() {
        const sorted = [];
        const tempHeap = [...this.heap];
        
        while (this.heap.length > 0) {
            sorted.push(this.extractMax());
        }
        
        this.heap = tempHeap;
        return sorted;
    }

    // Clear heap
    clear() {
        this.heap = [];
    }
}

// 3. MERGE SORT FOR SORTING BUGS BY SEVERITY AND DATE
export class BugSorter {
    // Merge sort implementation
    static mergeSort(bugs, compareFn) {
        if (bugs.length <= 1) return bugs;

        const mid = Math.floor(bugs.length / 2);
        const left = bugs.slice(0, mid);
        const right = bugs.slice(mid);

        return this.merge(
            this.mergeSort(left, compareFn),
            this.mergeSort(right, compareFn),
            compareFn
        );
    }

    static merge(left, right, compareFn) {
        const result = [];
        let i = 0, j = 0;

        while (i < left.length && j < right.length) {
            if (compareFn(left[i], right[j]) <= 0) {
                result.push(left[i]);
                i++;
            } else {
                result.push(right[j]);
                j++;
            }
        }

        return result.concat(left.slice(i)).concat(right.slice(j));
    }

    // Sort by severity (critical > high > medium > low)
    static sortBySeverity(bugs) {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return this.mergeSort(bugs, (a, b) => {
            return severityOrder[a.severity] - severityOrder[b.severity];
        });
    }

    // Sort by date (newest first)
    static sortByDate(bugs) {
        return this.mergeSort(bugs, (a, b) => {
            return new Date(b.createdAt) - new Date(a.createdAt);
        });
    }

    // Sort by severity then date
    static sortBySeverityAndDate(bugs) {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return this.mergeSort(bugs, (a, b) => {
            const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
            if (severityDiff !== 0) return severityDiff;
            return new Date(b.createdAt) - new Date(a.createdAt);
        });
    }
}

// 4. QUICK SORT FOR GENERAL PURPOSE SORTING
export class QuickSort {
    static sort(arr, compareFn) {
        if (arr.length <= 1) return arr;

        const pivot = arr[Math.floor(arr.length / 2)];
        const left = arr.filter(item => compareFn(item, pivot) < 0);
        const middle = arr.filter(item => compareFn(item, pivot) === 0);
        const right = arr.filter(item => compareFn(item, pivot) > 0);

        return [...this.sort(left, compareFn), ...middle, ...this.sort(right, compareFn)];
    }

    // Sort games by bounty
    static sortByBounty(games, ascending = false) {
        return this.sort(games, (a, b) => {
            return ascending ? a.bounty - b.bounty : b.bounty - a.bounty;
        });
    }

    // Sort by name
    static sortByName(items, ascending = true) {
        return this.sort(items, (a, b) => {
            const comparison = a.title.localeCompare(b.title);
            return ascending ? comparison : -comparison;
        });
    }
}

// 5. TRIE FOR AUTOCOMPLETE SEARCH
export class TrieNode {
    constructor() {
        this.children = new Map();
        this.isEndOfWord = false;
        this.game = null; // Store game object at end of word
    }
}

export class Trie {
    constructor() {
        this.root = new TrieNode();
    }

    // Insert game title into trie
    insert(game) {
        const word = game.title.toLowerCase();
        let node = this.root;

        for (const char of word) {
            if (!node.children.has(char)) {
                node.children.set(char, new TrieNode());
            }
            node = node.children.get(char);
        }

        node.isEndOfWord = true;
        node.game = game;
    }

    // Search for games with prefix
    searchWithPrefix(prefix) {
        const results = [];
        const word = prefix.toLowerCase();
        let node = this.root;

        // Navigate to prefix node
        for (const char of word) {
            if (!node.children.has(char)) {
                return results; // No matches
            }
            node = node.children.get(char);
        }

        // Collect all games with this prefix
        this._collectGames(node, results);
        return results;
    }

    // Helper to collect all games from a node
    _collectGames(node, results) {
        if (node.isEndOfWord && node.game) {
            results.push(node.game);
        }

        for (const child of node.children.values()) {
            this._collectGames(child, results);
        }
    }

    // Clear trie
    clear() {
        this.root = new TrieNode();
    }
}

// 6. QUEUE FOR MANAGING PENDING BUG REPORTS (FIFO)
export class BugQueue {
    constructor() {
        this.queue = [];
    }

    // Enqueue bug report
    enqueue(bug) {
        this.queue.push(bug);
    }

    // Dequeue bug report (FIFO)
    dequeue() {
        if (this.isEmpty()) return null;
        return this.queue.shift();
    }

    // Peek at first bug
    peek() {
        if (this.isEmpty()) return null;
        return this.queue[0];
    }

    // Check if queue is empty
    isEmpty() {
        return this.queue.length === 0;
    }

    // Get queue size
    size() {
        return this.queue.length;
    }

    // Get all pending bugs
    getAll() {
        return [...this.queue];
    }

    // Clear queue
    clear() {
        this.queue = [];
    }

    // Remove specific bug from queue
    remove(bugId) {
        this.queue = this.queue.filter(bug => bug.id !== bugId);
    }
}

// Export global instances
export const bugHashMap = new BugHashMap();
export const bugQueue = new BugQueue();
export const gameTrie = new Trie();
