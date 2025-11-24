// withdrawal.js - FINAL v17 (MUST BUY PLAN BEFORE WITHDRAWAL)

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { 
  getFirestore, doc, getDoc, collection, addDoc, setDoc, serverTimestamp, 
  updateDoc, increment, runTransaction 
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD0Y8AaK1EE2YdQWfCwoYQnjceOXGOD9Kc",
  authDomain: "cashvibes-c86f6.firebaseapp.com",
  projectId: "cashvibes-c86f6",
  storageBucket: "cashvibes-c86f6.firebasestorage.app",
  messagingSenderId: "164977046373",
  appId: "1:164977046373:web:19f8a637a46cd6e576e78c"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const walletBalance = document.getElementById('walletBalance');
const amountInput = document.getElementById('amount');
const submitBtn = document.getElementById('submitBtn');
const btnText = document.getElementById('btnText');
const loader = document.getElementById('loader');
const statusDiv = document.getElementById('status');
const withdrawForm = document.getElementById('withdrawForm');

let currentUser = null;
let userData = null;
const MIN_WITHDRAWAL = 1000;

// TOAST FUNCTION
function showToast(msg, isError = false) {
  const toast = document.createElement('div');
  toast.style.cssText = `
    position:fixed;top:20px;left:50%;transform:translateX(-50%);
    background:${isError ? '#e74c3c' : '#00a651'};color:white;
    padding:18px 50px;border-radius:50px;font-weight:900;z-index:9999;
    box-shadow:0 15px 40px rgba(0,0,0,0.4);font-size:1.3rem;
    animation:slide 0.5s ease;
  `;
  toast.innerHTML = `<strong>${msg}</strong>`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}
const style = document.createElement('style');
style.textContent = `@keyframes slide { from { transform:translateX(-50%) translateY(-100px); opacity:0; } to { opacity:1; } }`;
document.head.appendChild(style);

function updateBalance() {
  if (userData && userData.wallet !== undefined) {
    walletBalance.textContent = "₦" + Number(userData.wallet).toLocaleString();
  } else {
    walletBalance.textContent = "₦0.00";
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    showToast("Login required!", true);
    setTimeout(() => location.href = "login.html", 2000);
    return;
  }

  currentUser = user;
  await loadUserData();

  // Real-time balance
  db.collection("users").doc(user.uid).onSnapshot((snap) => {
    if (snap.exists()) {
      userData = snap.data();
      updateBalance();
    }
  });
});

async function loadUserData() {
  try {
    const docRef = doc(db, "users", currentUser.uid);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      userData = snap.data();
      userData.plans = userData.plans || [];
      updateBalance();
    }
  } catch (err) {
    console.error(err);
    showToast("Failed to load profile", true);
  }
}

// MAIN CHECK: MUST HAVE AT LEAST ONE PLAN
function hasPurchasedPlan() {
  return Array.isArray(userData.plans) && userData.plans.length > 0;
}

// FORM SUBMIT
withdrawForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (!currentUser || !userData) {
    showToast("Loading profile...", true);
    return;
  }

  // NEW BLOCKER — NO PLAN, NO WITHDRAWAL!
  if (!hasPurchasedPlan()) {
    showToast("Please kindly purchase a plan to be able to withdraw!", true);
    statusDiv.className = "status error";
    statusDiv.innerHTML = `
      <strong>Withdrawal Blocked</strong><br><br>
      You must purchase at least the ₦5,000 plan before you can withdraw.<br><br>
      <a href="plans.html" style="color:#1E90FF;font-weight:700;">Buy Plan Now →</a>
    `;
    statusDiv.style.display = "block";
    return;
  }

  const amount = Number(amountInput.value);
  const bankName = document.getElementById('bankName').value.trim();
  const accountNumber = document.getElementById('accountNumber').value.trim();
  const accountName = document.getElementById('accountName').value.trim();

  if (amount < MIN_WITHDRAWAL) {
    showToast(`Minimum withdrawal is ₦${MIN_WITHDRAWAL.toLocaleString()}!`, true);
    return;
  }
  if (amount > userData.wallet) {
    showToast("Insufficient balance!", true);
    return;
  }
  if (!bankName || !accountNumber || !accountName) {
    showToast("Fill all bank details!", true);
    return;
  }
  if (accountNumber.length !== 10) {
    showToast("Account number must be 10 digits!", true);
    return;
  }

  submitBtn.disabled = true;
  btnText.textContent = "Processing...";
  loader.style.display = "inline-block";
  statusDiv.style.display = "none";

  try {
    await runTransaction(db, async (transaction) => {
      const userRef = doc(db, "users", currentUser.uid);
      const snap = await transaction.get(userRef);
      if (!snap.exists()) throw "User not found";
      const data = snap.data();
      if (data.wallet < amount) throw "Insufficient balance";

      transaction.update(userRef, {
        wallet: increment(-amount),
        totalWithdrawals: increment(amount)
      });
    });

    const withdrawalData = {
      userId: currentUser.uid,
      userName: userData.username || "User",
      userEmail: currentUser.email || "",
      amount: amount,
      bank: bankName,
      accountNumber: accountNumber,
      accountName: accountName,
      status: "pending",
      timestamp: serverTimestamp()
    };

    const globalRef = await addDoc(collection(db, "withdrawals"), withdrawalData);
    await updateDoc(globalRef, { withdrawalId: globalRef.id });
    await setDoc(doc(db, "users", currentUser.uid, "withdrawals", globalRef.id), withdrawalData);

    statusDiv.className = "status success";
    statusDiv.innerHTML = `
      <strong style="font-size:1.5rem;color:#00a651;">₦${amount.toLocaleString()} REQUEST SENT!</strong><br><br>
      Approval in 5-30 minutes<br>
      <strong>Redirecting...</strong>
    `;
    statusDiv.style.display = "block";
    showToast("Withdrawal request sent!");

    setTimeout(() => {
      window.location.href = "account.html?from=withdrawal";
    }, 2500);

    withdrawForm.reset();

  } catch (err) {
    console.error(err);
    showToast("Failed! Try again", true);
    try {
      await updateDoc(doc(db, "users", currentUser.uid), { wallet: increment(amount) });
    } catch {}
  } finally {
    submitBtn.disabled = false;
    btnText.textContent = "Request Withdrawal";
    loader.style.display = "none";
  }
});

console.log("%c FIDSON WITHDRAWAL v17 — MUST BUY PLAN BEFORE WITHDRAWAL ", "background:#00a651;color:white;padding:15px;border-radius:15px;font-weight:900;");