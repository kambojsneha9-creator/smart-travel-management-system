/**
 * Smart Travel Planner Using AI & ML - Main Client Application Logic
 * Integrates Hugging Face 10K Dataset, Groq AI, Leaflet.js, Chart.js, and MySQL Auth.
 */

// Global API Base URL
const API_BASE = "http://127.0.0.1:5000/api";

// Application State
const AppState = {
  currentUser: null,
  authToken: localStorage.getItem("stp_auth_token") || null,
  activeTripPlan: null,
  leafletMapInstance: null,
  leafletMarkers: [],
  budgetCharts: { donut: null, bar: null },
  conversationId: "conv_" + Math.random().toString(36).substring(2, 10),
  datasetDestinations: [],
  userFavourites: [],
  userSavedTrips: []
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function money(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "₹0";
  return "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function getAuthHeaders(includeJson = true) {
  const headers = {};
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  if (AppState.authToken) {
    headers["Authorization"] = `Bearer ${AppState.authToken}`;
  }
  return headers;
}

function showToast(message, type = "info") {
  const existing = document.getElementById("toast-notification");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "toast-notification";
  toast.className = `toast-msg toast-${type}`;
  toast.style.cssText = `
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: ${type === 'error' ? '#991b1b' : type === 'success' ? '#166534' : '#173f39'};
    color: #fff;
    padding: 12px 24px;
    border-radius: 30px;
    font-size: 13.5px;
    font-weight: 600;
    box-shadow: 0 8px 24px rgba(0,0,0,0.25);
    z-index: 9999;
    animation: fadeIn 0.25s ease;
  `;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ============================================================================
// PHASE 22: ROUTE GUARDS & ACCESS CONTROL
// ============================================================================
const PROTECTED_ROUTES = [
  "planner",
  "dashboard-section",
  "favourites-section",
  "smart-finder-section",
  "comparison-section",
  "checklist-section"
];

function enforceRouteGuards() {
  const hash = (window.location.hash || "").replace("#", "").trim();
  if (PROTECTED_ROUTES.includes(hash)) {
    if (!AppState.currentUser) {
      window.location.hash = "#home";
      window.scrollTo({ top: 0, behavior: "smooth" });
      openAuthModal("login");
      showToast("Access restricted: Please sign in to access " + hash.replace(/-/g, " ") + ".", "info");
      return false;
    }
  }
  return true;
}

function setupGlobalRouteInterceptors() {
  document.addEventListener("click", e => {
    const link = e.target.closest("a[href^='#']");
    if (!link) return;
    const targetHash = link.getAttribute("href").replace("#", "").trim();
    if (PROTECTED_ROUTES.includes(targetHash) && !AppState.currentUser) {
      e.preventDefault();
      openAuthModal("login");
      showToast("Please sign in to access this feature.", "info");
    }
  });

  window.addEventListener("hashchange", enforceRouteGuards);
  window.addEventListener("popstate", enforceRouteGuards);
}

// ============================================================================
// AUTHENTICATION & SESSION MANAGEMENT
// ============================================================================
async function checkAuthSession() {
  if (!AppState.authToken) {
    clearAuthSession();
    enforceRouteGuards();
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(true)
    });
    const data = await res.json();
    if (res.ok && data.authenticated && data.user) {
      setAuthSession(AppState.authToken, data.user, false);
    } else {
      clearAuthSession();
      enforceRouteGuards();
    }
  } catch (err) {
    console.warn("Auth check failed:", err);
    clearAuthSession();
    enforceRouteGuards();
  }
}

function setAuthSession(token, user, isNewLogin = true) {
  AppState.authToken = token;
  AppState.currentUser = user;
  localStorage.setItem("stp_auth_token", token);

  // Unhide protected sections, hide public preview, show AI chat button
  const appContainer = document.getElementById("authenticated-app-container");
  const publicPreview = document.getElementById("public-preview-section");
  const chatBtn = document.getElementById("open-chat-btn");

  document.body.classList.add("user-authenticated");

  if (appContainer) {
    appContainer.style.display = "block";
    appContainer.classList.add("is-authenticated");
  }
  if (publicPreview) publicPreview.style.display = "none";
  if (chatBtn) chatBtn.style.display = "flex";

  renderUserNavbar();
  renderDashboard();
  loadDatasetDestinations();

  if (isNewLogin) {
    window.location.hash = "#dashboard-section";
    document.getElementById("dashboard-section")?.scrollIntoView({ behavior: "smooth" });
    showToast(`Welcome back, ${user.full_name}!`, "success");
  } else {
    enforceRouteGuards();
  }
}

function clearAuthSession() {
  AppState.authToken = null;
  AppState.currentUser = null;
  AppState.userSavedTrips = [];
  AppState.userFavourites = [];
  AppState.activeTripPlan = null;
  localStorage.removeItem("stp_auth_token");

  // Hide protected application, reveal public preview, hide AI chat button
  const appContainer = document.getElementById("authenticated-app-container");
  const publicPreview = document.getElementById("public-preview-section");
  const chatBtn = document.getElementById("open-chat-btn");

  document.body.classList.remove("user-authenticated");

  if (appContainer) {
    appContainer.style.display = "none";
    appContainer.classList.remove("is-authenticated");
  }
  if (publicPreview) publicPreview.style.display = "block";
  if (chatBtn) chatBtn.style.display = "none";

  closeChatDrawer();
  closeAuthModal();

  // Reset private DOM content so back navigation reveals nothing private
  const savedGrid = document.getElementById("saved-trips-grid");
  if (savedGrid) {
    savedGrid.innerHTML = `
      <div class="empty-state">
        <span class="empty-plane">📋</span>
        <h4>No saved trips yet.</h4>
        <p>Generate your first travel itinerary and save it to your account!</p>
      </div>
    `;
  }
  const favGrid = document.getElementById("dashboard-favourites-grid");
  if (favGrid) {
    favGrid.innerHTML = `
      <div class="empty-state">
        <span class="empty-plane">❤️</span>
        <h4>No favourite destinations added yet.</h4>
        <p>Explore places and click the heart icon to save your dream destinations!</p>
      </div>
    `;
  }

  // Reset planner results
  const results = document.getElementById("results");
  if (results) {
    results.innerHTML = `
      <div class="empty-state">
        <div class="empty-illustration">
          <span class="empty-plane">✈</span>
          <span class="empty-spark spark-one">✦</span>
          <span class="empty-spark spark-two">✧</span>
        </div>
        <h3>Your next adventure starts here.</h3>
        <p>
          Enter your destination, duration and budget above to generate a customized day-by-day travel plan.
        </p>
      </div>
    `;
  }

  renderGuestNavbar();

  // Redirect to home and replace history
  window.location.hash = "#home";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderGuestNavbar() {
  const container = document.getElementById("nav-auth-controls");
  const navLinks = document.getElementById("main-nav-links");
  const footerLinks = document.getElementById("footer-links");
  const heroCta = document.getElementById("hero-main-cta");
  const heroExplore = document.getElementById("hero-explore-btn");

  if (navLinks) {
    navLinks.innerHTML = `
      <a href="#home" class="nav-item active">Home</a>
      <a href="#about" class="nav-item">About</a>
    `;
  }

  if (container) {
    container.innerHTML = `
      <button class="nav-button auth-trigger-btn" id="open-auth-btn">Sign In / Register ↗</button>
    `;
    document.getElementById("open-auth-btn")?.addEventListener("click", () => openAuthModal("login"));
  }

  if (footerLinks) {
    footerLinks.innerHTML = `
      <a href="#home">Home</a>
      <a href="#about">About Project</a>
    `;
  }

  if (heroCta) {
    heroCta.onclick = () => openAuthModal("login");
  }
  if (heroExplore) {
    heroExplore.setAttribute("href", "#public-preview-section");
    heroExplore.textContent = "Platform Features ↓";
  }
}

function renderUserNavbar() {
  const container = document.getElementById("nav-auth-controls");
  const navLinks = document.getElementById("main-nav-links");
  const footerLinks = document.getElementById("footer-links");
  const heroCta = document.getElementById("hero-main-cta");
  const heroExplore = document.getElementById("hero-explore-btn");

  if (!AppState.currentUser) return;
  const initial = (AppState.currentUser.full_name || "U")[0].toUpperCase();
  const firstName = AppState.currentUser.full_name.split(' ')[0];

  if (navLinks) {
    navLinks.innerHTML = `
      <a href="#home" class="nav-item">Home</a>
      <a href="#planner" class="nav-item">Plan a Trip</a>
      <a href="#dashboard-section" class="nav-item active" id="nav-dashboard-link">Dashboard</a>
      <a href="#favourites-section" class="nav-item">Favourites</a>
      <a href="#smart-finder-section" class="nav-item">Explore Places</a>
      <a href="#comparison-section" class="nav-item">Compare</a>
      <a href="#checklist-section" class="nav-item">Packing Checklist</a>
      <a href="#chat-drawer" class="nav-item" id="nav-assistant-link">AI Assistant</a>
      <a href="#about" class="nav-item">About</a>
    `;
    document.getElementById("nav-assistant-link")?.addEventListener("click", e => {
      e.preventDefault();
      openChatDrawer();
    });
  }

  if (container) {
    container.innerHTML = `
      <div class="user-nav-profile-group">
        <a href="#dashboard-section" class="user-nav-badge" title="Profile & Settings">
          <span class="user-avatar-mini">${initial}</span>
          <span class="user-name-mini">${escapeHtml(firstName)}</span>
        </a>
        <button id="nav-logout-btn" class="btn-sm btn-outline nav-logout-btn">Logout</button>
      </div>
    `;
    document.getElementById("nav-logout-btn")?.addEventListener("click", handleLogout);
  }

  if (footerLinks) {
    footerLinks.innerHTML = `
      <a href="#home">Home</a>
      <a href="#planner">Plan Journey</a>
      <a href="#dashboard-section">Dashboard</a>
      <a href="#favourites-section">Favourites</a>
      <a href="#smart-finder-section">Explore Places</a>
      <a href="#about">About Project</a>
    `;
  }

  if (heroCta) {
    heroCta.onclick = () => {
      window.location.hash = "#planner";
      document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
    };
  }
  if (heroExplore) {
    heroExplore.setAttribute("href", "#dashboard-section");
    heroExplore.textContent = "Go to Dashboard ↓";
  }
}

async function handleLogout() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: "POST",
      headers: getAuthHeaders(true)
    });
  } catch (e) {}
  clearAuthSession();
  showToast("You have been logged out successfully.", "info");
}

// Auth Modal Management
function openAuthModal(tab = "login") {
  const overlay = document.getElementById("auth-modal-overlay");
  if (!overlay) return;
  overlay.classList.add("active");
  switchAuthTab(tab);
}

function closeAuthModal() {
  document.getElementById("auth-modal-overlay")?.classList.remove("active");
  document.getElementById("login-error-alert")?.style.setProperty("display", "none");
  document.getElementById("register-error-alert")?.style.setProperty("display", "none");
  document.getElementById("register-success-alert")?.style.setProperty("display", "none");
}

function switchAuthTab(tab) {
  const loginBtn = document.getElementById("tab-login-btn");
  const regBtn = document.getElementById("tab-register-btn");
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");

  if (tab === "login") {
    loginBtn?.classList.add("active");
    regBtn?.classList.remove("active");
    loginForm?.classList.add("active");
    regForm?.classList.remove("active");
  } else {
    regBtn?.classList.add("active");
    loginBtn?.classList.remove("active");
    regForm?.classList.add("active");
    loginForm?.classList.remove("active");
  }
}

// Password Criteria Realtime Feedback
function setupPasswordCriteriaListener() {
  const pwdInput = document.getElementById("reg-password");
  const confirmInput = document.getElementById("reg-confirm-password");
  const matchHint = document.getElementById("pwd-match-hint");

  if (pwdInput) {
    pwdInput.addEventListener("input", () => {
      const val = pwdInput.value;
      document.getElementById("crit-len")?.classList.toggle("valid", val.length >= 6);
      document.getElementById("crit-upper")?.classList.toggle("valid", /[A-Z]/.test(val));
      document.getElementById("crit-lower")?.classList.toggle("valid", /[a-z]/.test(val));
      document.getElementById("crit-num")?.classList.toggle("valid", /\d/.test(val));
      document.getElementById("crit-spec")?.classList.toggle("valid", /[!@#$%^&*(),.?":{}|<>\-_+=\[\]\\/`~]/.test(val));
    });
  }

  if (confirmInput && pwdInput && matchHint) {
    confirmInput.addEventListener("input", () => {
      if (!confirmInput.value) {
        matchHint.textContent = "";
      } else if (confirmInput.value === pwdInput.value) {
        matchHint.textContent = "✓ Passwords match";
        matchHint.style.color = "#166534";
      } else {
        matchHint.textContent = "✕ Passwords do not match";
        matchHint.style.color = "#b91c1c";
      }
    });
  }

  // Show/Hide password toggle buttons
  document.querySelectorAll(".pwd-toggle-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-target");
      const target = document.getElementById(targetId);
      if (target) {
        const isPwd = target.type === "password";
        target.type = isPwd ? "text" : "password";
        btn.textContent = isPwd ? "🙈" : "👁";
      }
    });
  });
}

// Login Form Submit
async function setupAuthForms() {
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  const loginErr = document.getElementById("login-error-alert");
  const regErr = document.getElementById("register-error-alert");
  const regSucc = document.getElementById("register-success-alert");

  loginForm?.addEventListener("submit", async e => {
    e.preventDefault();
    loginErr.style.display = "none";
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    const submitBtn = document.getElementById("login-submit-btn");
    submitBtn.disabled = true;
    submitBtn.innerHTML = "<span>Signing In...</span>";

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }
      setAuthSession(data.token, data.user);
      closeAuthModal();
    } catch (err) {
      loginErr.textContent = err.message;
      loginErr.style.display = "block";
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = "<span>Sign In to Dashboard</span> <span>↗</span>";
    }
  });

  regForm?.addEventListener("submit", async e => {
    e.preventDefault();
    regErr.style.display = "none";
    regSucc.style.display = "none";

    const full_name = document.getElementById("reg-fullname").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;
    const confirm_password = document.getElementById("reg-confirm-password").value;

    const submitBtn = document.getElementById("reg-submit-btn");
    submitBtn.disabled = true;
    submitBtn.innerHTML = "<span>Creating Account...</span>";

    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name, email, password, confirm_password })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed");
      }
      regSucc.textContent = data.message;
      regSucc.style.display = "block";
      setTimeout(() => {
        setAuthSession(data.token, data.user);
        closeAuthModal();
      }, 1000);
    } catch (err) {
      regErr.textContent = err.message;
      regErr.style.display = "block";
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = "<span>Create Account</span> <span>↗</span>";
    }
  });

  document.getElementById("tab-login-btn")?.addEventListener("click", () => switchAuthTab("login"));
  document.getElementById("tab-register-btn")?.addEventListener("click", () => switchAuthTab("register"));

  document.getElementById("switch-to-register")?.addEventListener("click", e => {
    e.preventDefault();
    switchAuthTab("register");
  });
  document.getElementById("switch-to-login")?.addEventListener("click", e => {
    e.preventDefault();
    switchAuthTab("login");
  });
  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal-overlay")?.addEventListener("click", e => {
    if (e.target.id === "auth-modal-overlay") closeAuthModal();
  });
  document.getElementById("edit-trip-modal-overlay")?.addEventListener("click", e => {
    if (e.target.id === "edit-trip-modal-overlay") document.getElementById("edit-trip-modal-overlay")?.classList.remove("active");
  });
  document.getElementById("feedback-modal-overlay")?.addEventListener("click", e => {
    if (e.target.id === "feedback-modal-overlay") document.getElementById("feedback-modal-overlay")?.classList.remove("active");
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      closeAuthModal();
      document.getElementById("edit-trip-modal-overlay")?.classList.remove("active");
      document.getElementById("feedback-modal-overlay")?.classList.remove("active");
      closeChatDrawer();
    }
  });

  document.getElementById("guest-login-btn")?.addEventListener("click", () => openAuthModal("login"));
  document.getElementById("btn-dashboard-logout")?.addEventListener("click", handleLogout);
  document.getElementById("public-cta-login-btn")?.addEventListener("click", () => openAuthModal("login"));
  document.getElementById("public-cta-register-btn")?.addEventListener("click", () => openAuthModal("register"));
}

function setupDashboardTabs() {
  document.querySelectorAll(".dashboard-tabs .tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".dashboard-tabs .tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".dashboard-user-view .tab-content").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      const targetId = btn.getAttribute("data-tab");
      document.getElementById(targetId)?.classList.add("active");
    });
  });
}

function setupDatasetFilters() {
  const searchInput = document.getElementById("dataset-dest-search");
  searchInput?.addEventListener("input", () => {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = AppState.datasetDestinations.filter(d => d.destination.toLowerCase().includes(query));
    renderDatasetDestinationsGrid(filtered);
  });

  document.querySelectorAll("#dataset-dest-pills .pill-btn").forEach(pill => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("#dataset-dest-pills .pill-btn").forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      const filter = pill.getAttribute("data-filter");
      if (filter === "all") {
        renderDatasetDestinationsGrid(AppState.datasetDestinations);
      } else {
        const filtered = AppState.datasetDestinations.filter(d => {
          const themes = (d.common_themes || []).join(" ").toLowerCase();
          const dest = d.destination.toLowerCase();
          if (filter === "heritage") return themes.includes("culture") || themes.includes("heritage") || dest.includes("jaipur") || dest.includes("delhi") || dest.includes("agra") || dest.includes("varanasi");
          if (filter === "nature") return themes.includes("nature") || themes.includes("hill") || dest.includes("manali") || dest.includes("shimla") || dest.includes("munnar") || dest.includes("ooty");
          if (filter === "beach") return themes.includes("beach") || dest.includes("goa") || dest.includes("kerala") || dest.includes("andaman") || dest.includes("vizag");
          return true;
        });
        renderDatasetDestinationsGrid(filtered);
      }
    });
  });
}

// ============================================================================
// DASHBOARD & FEATURED DESTINATIONS
// ============================================================================
const FEATURED_DESTINATIONS = [
  {
    name: "Jaipur, Rajasthan",
    query: "Jaipur",
    tag: "Heritage & Palaces",
    image: "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80",
    description: "Amber Palace, Hawa Mahal, vibrant bazaars, historic hilltop forts, and authentic royal Rajasthani dining."
  },
  {
    name: "Goa Coastlines",
    query: "Goa",
    tag: "Beaches & Coastal",
    image: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80",
    description: "Golden palm-fringed sands, sea-facing shacks, water adventures, Portuguese architecture, and night markets."
  },
  {
    name: "Manali, Himachal",
    query: "Manali",
    tag: "Himalayas & Valleys",
    image: "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=800&q=80",
    description: "Snow-draped peaks, Solang Valley excursions, pine forests, lively cafe culture, and scenic Rohtang Pass trails."
  },
  {
    name: "Kerala Backwaters",
    query: "Kerala",
    tag: "Serene Nature",
    image: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=800&q=80",
    description: "Emerald backwaters, traditional Alleppey houseboats, spice plantations, and Ayurvedic rejuvenation retreats."
  },
  {
    name: "Udaipur, Rajasthan",
    query: "Udaipur",
    tag: "Lakes & Royalty",
    image: "https://images.unsplash.com/photo-1615836245337-f5b9b2303f10?auto=format&fit=crop&w=800&q=80",
    description: "Lake Pichola boat cruises, grand City Palace courtyards, romantic sunset viewpoints, and regal heritage."
  },
  {
    name: "Leh Ladakh",
    query: "Leh",
    tag: "High Altitude",
    image: "https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=800&q=80",
    description: "Cobalt Pangong Tso, high Himalayan mountain passes, ancient Tibetan Buddhist gompas, and stargazing."
  },
  {
    name: "Varanasi, UP",
    query: "Varanasi",
    tag: "Spiritual Culture",
    image: "https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80",
    description: "Historic sacred river ghats, mesmerizing evening Ganga Aarti ceremonies, silk weaving, and spiritual traditions."
  },
  {
    name: "Paris, France",
    query: "Paris",
    tag: "World Landmark",
    image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80",
    description: "Iconic Eiffel Tower, Louvre masterpieces, charming Seine riverbanks, world-renowned patisseries, and art."
  }
];

function renderFeaturedDestinations() {
  const container = document.getElementById("featured-destinations-grid");
  if (!container) return;

  container.innerHTML = FEATURED_DESTINATIONS.map(d => {
    const isFav = AppState.userFavourites.some(f => f.destination.toLowerCase() === d.query.toLowerCase());

    return `
      <div class="dest-photo-card" data-dest="${escapeHtml(d.query)}">
        <div class="dest-photo-wrap">
          <img src="${d.image}" alt="${escapeHtml(d.name)}" class="dest-photo-img" loading="lazy">
          <span class="dest-photo-tag">${escapeHtml(d.tag)}</span>
          <button type="button" class="dest-photo-fav-btn ${isFav ? 'is-fav' : ''}" data-dest="${escapeHtml(d.query)}" title="Save to Favourites">
            ${isFav ? '❤️' : '🤍'}
          </button>
        </div>
        <div class="dest-photo-content">
          <h4 class="dest-photo-title">${escapeHtml(d.name)}</h4>
          <p class="dest-photo-desc">${escapeHtml(d.description)}</p>
          <div class="dest-photo-footer">
            <button type="button" class="dest-photo-explore-btn" data-dest="${escapeHtml(d.query)}">
              Explore &amp; Plan ↗
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  // Attach favorite click listeners
  container.querySelectorAll(".dest-photo-fav-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const dest = btn.getAttribute("data-dest");
      toggleFavouriteDestination(dest);
    });
  });

  // Attach explore & plan click listeners
  container.querySelectorAll(".dest-photo-explore-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-dest");
      const destInput = document.getElementById("destination");
      if (destInput) destInput.value = dest;
      window.location.hash = "#planner";
      document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
      destInput?.focus();
    });
  });
}

function setupDashboardSearchAndChips() {
  // Topbar destination search
  const topbarInput = document.getElementById("topbar-dest-search");
  topbarInput?.addEventListener("keydown", e => {
    if (e.key === "Enter" && topbarInput.value.trim()) {
      e.preventDefault();
      const query = topbarInput.value.trim();
      const destInput = document.getElementById("destination");
      if (destInput) destInput.value = query;
      window.location.hash = "#planner";
      document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
    }
  });

  // Dashboard destination search input
  const dashInput = document.getElementById("dashboard-search-input");
  const dashBtn = document.getElementById("btn-dash-search");

  function triggerDashSearch() {
    const query = (dashInput?.value || "").trim();
    if (!query) return;
    const destInput = document.getElementById("destination");
    if (destInput) destInput.value = query;
    window.location.hash = "#planner";
    document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
  }

  dashBtn?.addEventListener("click", triggerDashSearch);
  dashInput?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      triggerDashSearch();
    }
  });

  // Popular search chips
  document.querySelectorAll("#dash-popular-chips .chip-dest-tag").forEach(chip => {
    chip.addEventListener("click", () => {
      const dest = chip.getAttribute("data-dest");
      if (dashInput) dashInput.value = dest;
      const destInput = document.getElementById("destination");
      if (destInput) destInput.value = dest;
      window.location.hash = "#planner";
      document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
    });
  });

  // Quick access AI assistant button
  document.getElementById("qa-assistant-btn")?.addEventListener("click", () => {
    openChatDrawer();
  });
}

async function renderDashboard() {
  const userView = document.getElementById("dashboard-user-view");
  const guestView = document.getElementById("dashboard-guest-view");

  if (!AppState.currentUser) {
    if (userView) userView.style.display = "none";
    if (guestView) guestView.style.display = "block";
    return;
  }

  if (userView) userView.style.display = "block";
  if (guestView) guestView.style.display = "none";

  // Update user banner
  const nameEl = document.getElementById("dashboard-user-name");
  const emailEl = document.getElementById("dashboard-user-email");
  const avatarEl = document.getElementById("dashboard-avatar");
  const initial = (AppState.currentUser.full_name || "U")[0].toUpperCase();
  const firstName = AppState.currentUser.full_name.split(' ')[0];

  if (nameEl) nameEl.textContent = `Welcome back, ${AppState.currentUser.full_name}!`;
  if (emailEl) emailEl.textContent = `${AppState.currentUser.email} · Active Personal Dashboard`;
  if (avatarEl) avatarEl.textContent = initial;

  // Update sidebar user card
  const sideName = document.getElementById("sidebar-user-name");
  const sideEmail = document.getElementById("sidebar-user-email");
  const sideAvatar = document.getElementById("sidebar-avatar");
  if (sideName) sideName.textContent = AppState.currentUser.full_name;
  if (sideEmail) sideEmail.textContent = AppState.currentUser.email;
  if (sideAvatar) sideAvatar.textContent = initial;

  // Update topbar user pill
  const topName = document.getElementById("topbar-user-name");
  const topAvatar = document.getElementById("topbar-avatar");
  if (topName) topName.textContent = firstName;
  if (topAvatar) topAvatar.textContent = initial;

  // Render Featured Destinations
  renderFeaturedDestinations();

  // Load Saved Trips & Favourites
  await loadSavedTrips();
  await loadUserFavourites();
}

async function loadSavedTrips() {
  if (!AppState.currentUser) return;
  try {
    const res = await fetch(`${API_BASE}/trips`, {
      headers: getAuthHeaders(true)
    });
    const data = await res.json();
    AppState.userSavedTrips = data.trips || [];

    // Update badges and metrics
    const badge = document.getElementById("saved-trips-badge");
    const metricTrips = document.getElementById("metric-saved-trips");
    const metricDays = document.getElementById("metric-total-days");
    const metricBudget = document.getElementById("metric-total-budget");

    if (badge) badge.textContent = AppState.userSavedTrips.length;
    if (metricTrips) metricTrips.textContent = AppState.userSavedTrips.length;

    let totalDays = 0;
    let totalBudget = 0;
    AppState.userSavedTrips.forEach(t => {
      totalDays += (t.number_of_days || 0);
      totalBudget += (Number(t.budget) || 0);
    });

    if (metricDays) metricDays.textContent = totalDays;
    if (metricBudget) metricBudget.textContent = money(totalBudget);

    // Update Dashboard Budget Widget
    const widgetTotal = document.getElementById("dash-budget-total");
    const widgetAvg = document.getElementById("dash-budget-avg");
    const widgetDays = document.getElementById("dash-budget-days");
    const widgetCount = document.getElementById("dash-budget-count");

    const tripCount = AppState.userSavedTrips.length;
    const avgBudget = tripCount > 0 ? Math.round(totalBudget / tripCount) : 0;
    const avgDays = tripCount > 0 ? (totalDays / tripCount).toFixed(1) : 0;

    if (widgetTotal) widgetTotal.textContent = money(totalBudget);
    if (widgetAvg) widgetAvg.textContent = money(avgBudget);
    if (widgetDays) widgetDays.textContent = `${avgDays} Days`;
    if (widgetCount) widgetCount.textContent = `${tripCount} Trips`;

    renderSavedTripsGrid(AppState.userSavedTrips);
  } catch (err) {
    console.error("Failed to load saved trips:", err);
  }
}

function renderSavedTripsGrid(trips) {
  const grid = document.getElementById("saved-trips-grid");
  if (!grid) return;

  if (!trips || trips.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <span class="empty-plane">📋</span>
        <h4>No saved trips yet.</h4>
        <p>Plan a journey using the form below and click "Save Trip to Account"!</p>
        <a href="#planner" class="btn-sm btn-primary">Start Planning Now</a>
      </div>
    `;
    return;
  }

  grid.innerHTML = trips.map(t => {
    const sourceBadge = `<span class="tag" style="background:#eff6ff; color:#1d4ed8;">✈️ Saved Plan</span>`;

    return `
      <div class="saved-trip-card" data-trip-id="${t.trip_id}">
        <div>
          <div class="card-header-top">
            <h4>${escapeHtml(t.destination)}</h4>
            ${sourceBadge}
          </div>
          <div class="card-meta-tags">
            <span class="tag">📅 ${escapeHtml(t.number_of_days)} Days</span>
            <span class="tag">💰 ${money(t.budget)}</span>
            <span class="tag">👥 ${escapeHtml(t.companions)}</span>
            <span class="tag">🎯 ${escapeHtml(t.travel_theme)}</span>
          </div>
          <p class="card-summary-snippet">
            Saved on ${new Date(t.created_at).toLocaleDateString()} · ${escapeHtml(t.travel_pace)} Pace.
          </p>
        </div>

        <div class="card-actions-bar">
          <button class="btn-sm btn-primary btn-view-saved-trip" data-id="${t.trip_id}">View Plan ↗</button>
          <button class="btn-sm btn-outline btn-download-pdf-trip" data-id="${t.trip_id}">PDF 📄</button>
          <button class="btn-sm btn-outline btn-edit-trip" data-id="${t.trip_id}">Edit ✏️</button>
          <button class="btn-sm btn-danger-outline btn-delete-trip" data-id="${t.trip_id}">Delete 🗑️</button>
        </div>
      </div>
    `;
  }).join("");

  // Attach action listeners
  grid.querySelectorAll(".btn-view-saved-trip").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.getAttribute("data-id"));
      const trip = AppState.userSavedTrips.find(x => x.trip_id === id);
      if (trip) {
        viewSavedTripInPlanner(trip);
      }
    });
  });

  grid.querySelectorAll(".btn-download-pdf-trip").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      downloadTripPdf(id);
    });
  });

  grid.querySelectorAll(".btn-edit-trip").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.getAttribute("data-id"));
      const trip = AppState.userSavedTrips.find(x => x.trip_id === id);
      if (trip) openEditTripModal(trip);
    });
  });

  grid.querySelectorAll(".btn-delete-trip").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.getAttribute("data-id"));
      deleteTrip(id);
    });
  });
}

function viewSavedTripInPlanner(trip) {
  const planPayload = {
    destination: trip.destination,
    duration_days: trip.number_of_days,
    budget_amount: trip.budget,
    companions: trip.companions,
    theme: trip.travel_theme,
    pace: trip.travel_pace,
    source: trip.source_type,
    daily_plan: trip.generated_itinerary,
    budget_breakdown: trip.estimated_budget,
    trip_id: trip.trip_id,
    is_saved: true
  };

  const results = document.getElementById("results");
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = `Viewing Saved Trip: ${trip.destination}`;

  if (results) {
    results.innerHTML = renderPlan(planPayload, 0, trip.source_type);
    document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
    initializeMapAndCharts(planPayload);
  }
}

async function downloadTripPdf(tripId) {
  showToast("Preparing your itinerary PDF...", "info");
  try {
    const res = await fetch(`${API_BASE}/trips/${tripId}/pdf`, {
      headers: getAuthHeaders(false)
    });
    if (!res.ok) throw new Error("Could not download PDF");
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Trip_Itinerary_${tripId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("PDF downloaded successfully!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteTrip(tripId) {
  if (!confirm("Are you sure you want to delete this saved trip? This cannot be undone.")) return;
  try {
    const res = await fetch(`${API_BASE}/trips/${tripId}`, {
      method: "DELETE",
      headers: getAuthHeaders(true)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to delete trip");
    showToast(data.message, "success");
    await loadSavedTrips();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// Edit Trip Modal
function openEditTripModal(trip) {
  const modal = document.getElementById("edit-trip-modal-overlay");
  if (!modal) return;
  document.getElementById("edit-trip-id").value = trip.trip_id;
  document.getElementById("edit-dest").value = trip.destination;
  document.getElementById("edit-days").value = trip.number_of_days;
  document.getElementById("edit-budget").value = trip.budget;
  document.getElementById("edit-companions").value = trip.companions || "Couple";
  document.getElementById("edit-theme").value = trip.travel_theme || "Culture";
  document.getElementById("edit-regenerate").checked = false;
  modal.classList.add("active");
}

function setupEditTripModal() {
  const modal = document.getElementById("edit-trip-modal-overlay");
  const form = document.getElementById("edit-trip-form");
  document.getElementById("edit-trip-modal-close")?.addEventListener("click", () => modal.classList.remove("active"));
  document.getElementById("btn-cancel-edit-trip")?.addEventListener("click", () => modal.classList.remove("active"));

  form?.addEventListener("submit", async e => {
    e.preventDefault();
    const tripId = document.getElementById("edit-trip-id").value;
    const destination = document.getElementById("edit-dest").value;
    const days = Number(document.getElementById("edit-days").value);
    const budget = Number(document.getElementById("edit-budget").value);
    const companions = document.getElementById("edit-companions").value;
    const theme = document.getElementById("edit-theme").value;
    const regenerate = document.getElementById("edit-regenerate").checked;

    const btn = document.getElementById("btn-save-edited-trip");
    btn.disabled = true;
    btn.textContent = regenerate ? "Regenerating Itinerary..." : "Saving...";

    try {
      const res = await fetch(`${API_BASE}/trips/${tripId}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ destination, days, budget, companions, theme, regenerate })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      showToast("Trip updated successfully!", "success");
      modal.classList.remove("active");
      await loadSavedTrips();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Changes";
    }
  });
}

// ============================================================================
// FAVOURITE DESTINATIONS (10K DATASET INTEGRATION)
// ============================================================================
async function loadDatasetDestinations() {
  if (!AppState.currentUser) return;
  try {
    const res = await fetch(`${API_BASE}/favourites/destinations/dataset`, {
      headers: getAuthHeaders(true)
    });
    if (res.status === 401) {
      clearAuthSession();
      return;
    }
    const data = await res.json();
    AppState.datasetDestinations = data.destinations || [];
    renderDatasetDestinationsGrid(AppState.datasetDestinations);
    setupDestinationAutocomplete();
  } catch (err) {
    console.error("Failed to fetch dataset destinations:", err);
  }
}

function renderDatasetDestinationsGrid(destinations) {
  const grid = document.getElementById("dataset-dest-grid");
  if (!grid) return;

  grid.innerHTML = destinations.slice(0, 12).map(d => {
    const isFav = AppState.userFavourites.some(f => f.destination.toLowerCase() === d.destination.toLowerCase());
    const highlights = Array.isArray(d.highlights) && d.highlights.length ? d.highlights.join(" · ") : "Scenic tourist spots";

    return `
      <div class="dest-card" data-dest="${escapeHtml(d.destination)}">
        <div>
          <div class="dest-card-head">
            <h4>${escapeHtml(d.destination)}</h4>
            <button class="fav-heart-btn ${isFav ? 'is-fav' : ''}" data-dest="${escapeHtml(d.destination)}" title="Save to Favourites">
              ${isFav ? '❤️' : '🤍'}
            </button>
          </div>
          <div class="card-meta-tags">
            <span class="tag">📍 Popular Destination</span>
            <span class="tag">📅 ${d.available_durations ? d.available_durations.slice(0, 4).join(', ') : '3'} Days</span>
          </div>
          <p class="card-summary-snippet">
            <strong>Highlights:</strong> ${escapeHtml(highlights)}
          </p>
        </div>

        <div class="card-actions-bar">
          <button class="btn-sm btn-primary btn-plan-fav-dest" data-dest="${escapeHtml(d.destination)}">
            Plan Journey ↗
          </button>
        </div>
      </div>
    `;
  }).join("");

  // Attach favorite click listeners
  grid.querySelectorAll(".fav-heart-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-dest");
      toggleFavouriteDestination(dest);
    });
  });

  grid.querySelectorAll(".btn-plan-fav-dest").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-dest");
      generateDatasetPlanForDestination(dest);
    });
  });
}

async function loadUserFavourites() {
  if (!AppState.currentUser) return;
  try {
    const res = await fetch(`${API_BASE}/favourites`, {
      headers: getAuthHeaders(true)
    });
    const data = await res.json();
    AppState.userFavourites = data.favourites || [];

    // Update badges
    const badge = document.getElementById("fav-dest-badge");
    const metricFavs = document.getElementById("metric-fav-dests");
    if (badge) badge.textContent = AppState.userFavourites.length;
    if (metricFavs) metricFavs.textContent = AppState.userFavourites.length;

    renderDashboardFavouritesGrid(AppState.userFavourites);
    renderFeaturedDestinations();
    // Re-render dataset grid to reflect heart icons
    if (AppState.datasetDestinations.length) {
      renderDatasetDestinationsGrid(AppState.datasetDestinations);
    }
  } catch (err) {
    console.error("Failed to load favourites:", err);
  }
}

function renderDashboardFavouritesGrid(favourites) {
  const grid = document.getElementById("dashboard-favourites-grid");
  if (!grid) return;

  if (!favourites || favourites.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <span class="empty-plane">❤️</span>
        <h4>No favourite destinations added yet.</h4>
        <p>Explore places below and click the heart icon to save your dream destinations!</p>
        <a href="#favourites-section" class="btn-sm btn-primary">Explore Destinations</a>
      </div>
    `;
    return;
  }

  grid.innerHTML = favourites.map(f => {
    return `
      <div class="fav-dest-card">
        <div>
          <div class="card-header-top">
            <h4>${escapeHtml(f.destination)}</h4>
            <span class="tag">❤️ Favourite</span>
          </div>
          <div class="card-meta-tags">
            <span class="tag">📍 Verified Destination</span>
          </div>
          <p class="card-summary-snippet">
            Added on ${new Date(f.created_at).toLocaleDateString()}.
          </p>
        </div>

        <div class="card-actions-bar">
          <button class="btn-sm btn-primary btn-plan-fav-dest" data-dest="${escapeHtml(f.destination)}">
            Plan Journey ↗
          </button>
          <button class="btn-sm btn-danger-outline btn-remove-fav" data-id="${f.favourite_id}">
            Remove
          </button>
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll(".btn-plan-fav-dest").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-dest");
      generateDatasetPlanForDestination(dest);
    });
  });

  grid.querySelectorAll(".btn-remove-fav").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      await removeFavourite(id);
    });
  });
}

async function toggleFavouriteDestination(dest) {
  if (!AppState.currentUser) {
    showToast("Please sign in to save favourite destinations.", "info");
    openAuthModal("login");
    return;
  }

  const existing = AppState.userFavourites.find(f => f.destination.toLowerCase() === dest.toLowerCase());
  if (existing) {
    await removeFavourite(existing.favourite_id);
  } else {
    try {
      const res = await fetch(`${API_BASE}/favourites`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ destination: dest })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add favourite");
      showToast(data.message, "success");
      await loadUserFavourites();
    } catch (err) {
      showToast(err.message, "error");
    }
  }
}

async function removeFavourite(favouriteId) {
  try {
    const res = await fetch(`${API_BASE}/favourites/${favouriteId}`, {
      method: "DELETE",
      headers: getAuthHeaders(true)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to remove favourite");
    showToast(data.message, "info");
    await loadUserFavourites();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function generateDatasetPlanForDestination(dest) {
  document.getElementById("destination").value = dest;
  document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
  document.getElementById("trip-form")?.dispatchEvent(new Event("submit"));
}

function setupDestinationAutocomplete() {
  const input = document.getElementById("destination");
  const dropdown = document.getElementById("dest-autocomplete");
  if (!input || !dropdown) return;

  input.addEventListener("input", () => {
    const val = input.value.trim().toLowerCase();
    if (val.length < 2) {
      dropdown.style.display = "none";
      return;
    }

    const matches = AppState.datasetDestinations.filter(d =>
      d.destination.toLowerCase().includes(val)
    ).slice(0, 6);

    if (matches.length === 0) {
      dropdown.style.display = "none";
      return;
    }

    dropdown.innerHTML = matches.map(m => `
      <div class="autocomplete-item" data-val="${escapeHtml(m.destination)}">
        <strong>${escapeHtml(m.destination)}</strong>
        <small style="color:#667a70;">Popular Destination</small>
      </div>
    `).join("");
    dropdown.style.display = "block";

    dropdown.querySelectorAll(".autocomplete-item").forEach(item => {
      item.addEventListener("click", () => {
        input.value = item.getAttribute("data-val");
        dropdown.style.display = "none";
      });
    });
  });

  document.addEventListener("click", e => {
    if (!input.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.style.display = "none";
    }
  });
}

// ============================================================================
// MAIN PLANNER, ITINERARY RENDERING & SAVE TRIP
// ============================================================================
function renderSource(source) {
  const norm = String(source || "").toLowerCase();
  let title = "Dataset Recommendation";
  let subtitle = "Curated itinerary framework from Triip travel dataset";
  let icon = "🗂️";
  let className = "source-dataset";

  if (norm.includes("ai-enriched") || norm.includes("enriched")) {
    title = "Dataset Recommendation (AI-Enriched)";
    subtitle = "Dataset itinerary framework enriched with verified local attractions via Groq AI";
    icon = "🗂️";
    className = "source-dataset";
  } else if (norm.includes("ai") || norm.includes("generative")) {
    title = "Generative AI";
    subtitle = "Custom itinerary generated by Groq AI";
    icon = "✦";
    className = "source-ai";
  }

  return `
    <div class="source-panel ${className}">
      <span class="source-icon">${icon}</span>
      <div>
        <strong>Recommendation Source: ${escapeHtml(title)}</strong>
        <small>${escapeHtml(subtitle)}</small>
      </div>
    </div>
  `;
}

function renderStops(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return `<p class="stop-activity">No detailed activities were provided.</p>`;
  }

  return `
    <div class="stops-list">
      ${stops.map((stop, index) => {
        if (typeof stop !== "object" || stop === null) {
          return `
            <div class="stop-card">
              <div class="stop-activity">${escapeHtml(stop)}</div>
            </div>
          `;
        }

        const place = stop.place || stop.name || stop.attraction || "Activity";
        const time = stop.time || stop.period || "";
        const activity = stop.activity || stop.description || "";
        const cost = stop.estimated_cost;
        const travelDuration = stop.travel_duration;

        return `
          <article class="stop-card">
            <div class="stop-heading">
              <span class="stop-number">${index + 1}</span>
              <div class="stop-title">
                <h5>${escapeHtml(place)}</h5>
                ${time ? `<span class="stop-time">${escapeHtml(time)}</span>` : ""}
              </div>
            </div>

            ${activity ? `
              <p class="stop-activity">${escapeHtml(activity)}</p>
            ` : ""}

            <div class="stop-meta">
              ${cost !== undefined && cost !== null && cost !== ""
                ? `<span>Estimated cost: ${escapeHtml(money(cost))}</span>`
                : ""}
              ${travelDuration
                ? `<span>Travel transit: ${escapeHtml(travelDuration)}</span>`
                : ""}
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function renderDailyPlan(dailyPlan) {
  if (!Array.isArray(dailyPlan)) {
    return `<div class="plan-text">${escapeHtml(String(dailyPlan || ""))}</div>`;
  }
  if (dailyPlan.length === 0) {
    return `<p>No day-wise details were provided.</p>`;
  }

  return `
    <div class="days-list">
      ${dailyPlan.map((day, index) => {
        const dayNumber = day.day || index + 1;
        const title = day.title || `Day ${dayNumber} Exploration`;
        const stops = day.stops || day.activities || [];
        const dayCost = day.estimated_day_cost;

        return `
          <article class="day-card" data-day="${dayNumber}">
            <div class="day-heading">
              <div>
                <span class="day-label">DAY ${escapeHtml(dayNumber)}</span>
                <h4>${escapeHtml(title)}</h4>
              </div>
              ${dayCost ? `<span class="day-cost">${escapeHtml(money(dayCost))}</span>` : ""}
            </div>
            ${renderStops(stops)}
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function renderBudget(budget) {
  if (!budget || typeof budget !== "object" || Array.isArray(budget)) {
    return "";
  }

  const total = budget.estimated_total ?? budget.total ?? 0;
  const perPerson = budget.per_person_cost;
  const travellers = budget.num_travellers;
  const status = budget.budget_status || "";
  const assumptions = budget.assumptions || "";
  const explanation = budget.budget_explanation || "";
  const disclaimer = budget.disclaimer || "AI/heuristic cost estimate in INR. Verify before travel.";

  let statusClass = "status-within";
  let statusIcon = "✓";
  if (status.toLowerCase().includes("unrealistic")) {
    statusClass = "status-unrealistic";
    statusIcon = "✕";
  } else if (status.toLowerCase().includes("tight") || status.toLowerCase().includes("moderate")) {
    statusClass = "status-tight";
    statusIcon = "⚠️";
  }

  const categoryItems = [
    { label: "Accommodation (Stay)", value: budget.accommodation },
    { label: "Food & Dining", value: budget.food },
    { label: "Local Transport", value: budget.local_transport },
    { label: "Attraction Fees & Sightseeing", value: budget.attraction_fees },
    { label: "Miscellaneous & Buffer", value: budget.miscellaneous }
  ].filter(item => item.value !== undefined && item.value !== null);

  return `
    <section class="budget-section">
      <h4>ESTIMATED BUDGET BREAKDOWN &amp; VISUAL ANALYTICS (INR)</h4>

      <div class="budget-summary-card">
        <div class="budget-summary-left">
          <small>Total Estimated Cost</small>
          <span class="total-amount">${escapeHtml(money(total))}</span>
        </div>

        <div class="budget-summary-right">
          ${perPerson !== undefined && perPerson !== null ? `
            <span class="per-person-pill">
              👤 ${escapeHtml(money(perPerson))} / person ${travellers ? `(${escapeHtml(travellers)} travellers)` : ''}
            </span>
          ` : ""}

          ${status ? `
            <span class="budget-status-pill ${statusClass}">
              ${statusIcon} ${escapeHtml(status)}
            </span>
          ` : ""}
        </div>
      </div>

      <div class="budget-grid">
        ${categoryItems.map(item => `
          <div class="budget-item">
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(money(item.value))}</strong>
          </div>
        `).join("")}
      </div>

      <!-- Chart.js Visualization Container -->
      <div class="budget-charts-wrapper">
        <div class="charts-grid-2">
          <div class="chart-box">
            <h5>Expense Distribution (Donut Chart)</h5>
            <div class="chart-canvas-container">
              <canvas id="budgetDonutChart"></canvas>
            </div>
          </div>
          <div class="chart-box">
            <h5>Budget Comparison (Target vs Estimated)</h5>
            <div class="chart-canvas-container">
              <canvas id="budgetBarChart"></canvas>
            </div>
          </div>
        </div>
      </div>

      ${assumptions || explanation ? `
        <div class="budget-notes-box">
          ${assumptions ? `<strong>Assumptions:</strong> ${escapeHtml(assumptions)}` : ''}
          ${explanation ? `<p style="margin-top: 6px;"><strong>Budget Realism:</strong> ${escapeHtml(explanation)}</p>` : ''}
        </div>
      ` : ""}

      <p class="small-note">
        ⓘ ${escapeHtml(disclaimer)}
      </p>
    </section>
  `;
}

function renderPlan(plan, index, responseSource) {
  const source = plan.source || responseSource || "Dataset Recommendation";
  const destination = plan.destination || "Suggested trip";
  const days = plan.duration_days || plan.days || "N/A";
  const budget = plan.budget_amount ?? plan.budget;
  const score = Number(plan.match_score);
  const isDataset = !String(source).toLowerCase().includes("ai");
  const hasScore = isDataset && Number.isFinite(score);

  const budgetText = budget !== undefined && budget !== null ? money(budget) : "Not specified";

  return `
    <article class="trip-card" id="active-trip-card">
      <div class="trip-card-head">
        <div>
          <h3>${escapeHtml(destination)}</h3>
          <div class="meta">
            <span class="tag">📅 ${escapeHtml(days)} days</span>
            <span class="tag">💰 Target: ${escapeHtml(budgetText)}</span>
          </div>
        </div>

        ${hasScore ? `<span class="score">Dataset Match: ${(score * 100).toFixed(1)}%</span>` : ""}
      </div>

      <div class="trip-card-body">
        ${renderSource(source)}

        <!-- Top Action Bar (Save to Account, Download PDF, Chat context) -->
        <div class="card-actions-bar" style="margin-bottom: 20px; border-bottom: 1px solid #eef2ee; padding-bottom: 14px;">
          <button class="btn-sm btn-primary" id="btn-save-this-trip">
            💾 Save Trip to Account
          </button>
          <button class="btn-sm btn-outline" id="btn-download-this-pdf">
            📄 Download PDF Itinerary
          </button>
          <button class="btn-sm btn-outline" id="btn-chat-about-trip">
            💬 Ask AI Assistant About This Trip
          </button>
        </div>

        ${plan.notice ? `
          <div class="plan-notice-card">
            <strong>Plan Notice:</strong> ${escapeHtml(plan.notice)}
          </div>
        ` : ""}

        <!-- Leaflet Map Section -->
        <div class="itinerary-map-section">
          <div class="map-header">
            <h4>🗺️ Interactive Route Map &amp; Landmarks</h4>
            <div class="map-day-filters" id="map-day-filters">
              <button class="map-day-pill active" data-day="all">All Days</button>
            </div>
          </div>
          <div id="itinerary-map" class="itinerary-leaflet-map"></div>
        </div>

        <h4>DAY-WISE ITINERARY</h4>
        ${renderDailyPlan(plan.daily_plan)}

        ${renderBudget(plan.budget_breakdown)}

        <p class="small-note">
          Estimated costs and activities are based on AI and travel dataset models and do not reflect real-time live availability. Please verify before travelling.
        </p>
      </div>
    </article>
  `;
}

// Map and Chart Initializers
async function initializeMapAndCharts(plan) {
  AppState.activeTripPlan = plan;

  // Initialize Charts
  const bb = plan.budget_breakdown;
  if (bb && typeof bb === "object") {
    renderBudgetCharts(bb);
  }

  // Fetch coordinates and render Leaflet Map
  await renderLeafletMap(plan.destination, plan.daily_plan);

  // Setup Save Trip & PDF Download Listeners
  document.getElementById("btn-save-this-trip")?.addEventListener("click", () => saveCurrentTrip(plan));
  document.getElementById("btn-download-this-pdf")?.addEventListener("click", () => downloadCurrentItineraryPdf(plan));
  document.getElementById("btn-chat-about-trip")?.addEventListener("click", () => openChatForCurrentTrip(plan));
}

function renderBudgetCharts(budget) {
  const donutCanvas = document.getElementById("budgetDonutChart");
  const barCanvas = document.getElementById("budgetBarChart");

  if (AppState.budgetCharts.donut) {
    AppState.budgetCharts.donut.destroy();
    AppState.budgetCharts.donut = null;
  }
  if (AppState.budgetCharts.bar) {
    AppState.budgetCharts.bar.destroy();
    AppState.budgetCharts.bar = null;
  }

  const accommodation = Number(budget.accommodation || 0);
  const food = Number(budget.food || 0);
  const transport = Number(budget.local_transport || 0);
  const attraction = Number(budget.attraction_fees || 0);
  const misc = Number(budget.miscellaneous || 0);
  const estimatedTotal = Number(budget.estimated_total || (accommodation + food + transport + attraction + misc));
  const userBudget = Number(budget.user_budget || estimatedTotal);
  const perPerson = Number(budget.per_person_cost || estimatedTotal);

  if (donutCanvas && window.Chart) {
    AppState.budgetCharts.donut = new Chart(donutCanvas, {
      type: "doughnut",
      data: {
        labels: ["Stay", "Food", "Transit", "Sightseeing", "Buffer"],
        datasets: [{
          data: [accommodation, food, transport, attraction, misc],
          backgroundColor: ["#173f39", "#246653", "#e06b3a", "#edaa76", "#71817b"],
          borderWidth: 2,
          borderColor: "#fff"
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.label}: ₹${ctx.parsed.toLocaleString('en-IN')}`
            }
          }
        }
      }
    });
  }

  if (barCanvas && window.Chart) {
    AppState.budgetCharts.bar = new Chart(barCanvas, {
      type: "bar",
      data: {
        labels: ["Target Budget", "Estimated Cost", "Per Person"],
        datasets: [{
          label: "Amount (₹)",
          data: [userBudget, estimatedTotal, perPerson],
          backgroundColor: [
            userBudget < estimatedTotal ? "#dc2626" : "#246653",
            "#173f39",
            "#e06b3a"
          ],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: val => "₹" + val.toLocaleString('en-IN') }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ₹${ctx.parsed.y.toLocaleString('en-IN')}`
            }
          }
        }
      }
    });
  }
}

async function renderLeafletMap(destination, dailyPlan) {
  const mapContainer = document.getElementById("itinerary-map");
  if (!mapContainer || !window.L) return;

  if (AppState.leafletMapInstance) {
    AppState.leafletMapInstance.remove();
    AppState.leafletMapInstance = null;
  }

  try {
    const res = await fetch(`${API_BASE}/explore/coordinates`, {
      method: "POST",
      headers: getAuthHeaders(true),
      body: JSON.stringify({ destination, daily_plan: dailyPlan })
    });
    if (res.status === 401) {
      clearAuthSession();
      openAuthModal("login");
      return;
    }
    const geoData = await res.json();
    const center = geoData.center || [26.9124, 75.7873]; // fallback Jaipur center

    const map = L.map("itinerary-map").setView(center, 12);
    AppState.leafletMapInstance = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18
    }).addTo(map);

    const stops = geoData.stops_with_coords || [];
    AppState.leafletMarkers = [];
    const latLngs = [];

    // Setup day filter pills
    const filtersContainer = document.getElementById("map-day-filters");
    if (filtersContainer) {
      const daysList = [...new Set(stops.map(s => s.day))].sort((a,b) => a-b);
      filtersContainer.innerHTML = `
        <button class="map-day-pill active" data-day="all">All Days (${stops.length})</button>
        ${daysList.map(d => `<button class="map-day-pill" data-day="${d}">Day ${d}</button>`).join("")}
      `;

      filtersContainer.querySelectorAll(".map-day-pill").forEach(pill => {
        pill.addEventListener("click", () => {
          filtersContainer.querySelectorAll(".map-day-pill").forEach(p => p.classList.remove("active"));
          pill.classList.add("active");
          const selectedDay = pill.getAttribute("data-day");
          filterMapMarkersByDay(selectedDay);
        });
      });
    }

    stops.forEach(s => {
      const marker = L.marker([s.lat, s.lng]).addTo(map);
      marker.bindPopup(`
        <div style="font-family:'DM Sans',sans-serif; max-width:220px;">
          <strong style="color:#173f39; font-size:14px;">${escapeHtml(s.place)}</strong><br/>
          <small style="color:#e06b3a; font-weight:700;">DAY ${s.day} · ${escapeHtml(s.time || s.period)}</small>
          <p style="margin:4px 0 0 0; font-size:12px; color:#4a5568;">${escapeHtml(s.activity || '')}</p>
        </div>
      `);
      marker._day = s.day;
      AppState.leafletMarkers.push(marker);
      latLngs.push([s.lat, s.lng]);
    });

    if (latLngs.length > 0) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40] });
    }
  } catch (err) {
    console.warn("Leaflet map initialization note:", err);
  }
}

function filterMapMarkersByDay(day) {
  if (!AppState.leafletMapInstance) return;
  const map = AppState.leafletMapInstance;
  const visibleBounds = [];

  AppState.leafletMarkers.forEach(m => {
    if (day === "all" || String(m._day) === String(day)) {
      if (!map.hasLayer(m)) m.addTo(map);
      visibleBounds.push(m.getLatLng());
    } else {
      if (map.hasLayer(m)) map.removeLayer(m);
    }
  });

  if (visibleBounds.length > 0) {
    map.fitBounds(L.latLngBounds(visibleBounds), { padding: [30, 30] });
  }
}

async function saveCurrentTrip(plan) {
  if (!AppState.currentUser) {
    showToast("Please sign in or create an account to save trips.", "info");
    openAuthModal("login");
    return;
  }

  const payload = {
    destination: plan.destination,
    number_of_days: plan.duration_days || plan.days,
    budget: plan.budget_amount,
    companions: plan.companions,
    travel_theme: plan.theme,
    travel_pace: plan.pace,
    generated_itinerary: plan.daily_plan,
    estimated_budget: plan.budget_breakdown,
    source_type: plan.source
  };

  try {
    const res = await fetch(`${API_BASE}/trips`, {
      method: "POST",
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save trip");
    showToast(data.message, "success");
    await loadSavedTrips();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function downloadCurrentItineraryPdf(plan) {
  showToast("Generating PDF download...", "info");
  try {
    const res = await fetch(`${API_BASE}/itinerary/pdf`, {
      method: "POST",
      headers: getAuthHeaders(true),
      body: JSON.stringify(plan)
    });
    if (res.status === 401) {
      clearAuthSession();
      openAuthModal("login");
      showToast("Please log in to download PDF.", "error");
      return;
    }
    if (!res.ok) throw new Error("PDF generation failed");
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Itinerary_${plan.destination}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("PDF downloaded successfully!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openChatForCurrentTrip(plan) {
  openChatDrawer();
  const indicator = document.getElementById("chat-trip-context-indicator");
  if (indicator) {
    indicator.textContent = `Context: ${plan.destination} (${plan.duration_days || plan.days} Days, ₹${plan.budget_amount})`;
  }
  const chatInput = document.getElementById("chat-input");
  if (chatInput) {
    chatInput.value = `Can you suggest unique local food and attractions for my trip to ${plan.destination}?`;
    chatInput.focus();
  }
}

// ============================================================================
// MAIN PLANNER FORM SUBMISSION
// ============================================================================
function setupPlannerForm() {
  const form = document.getElementById("trip-form");
  const results = document.getElementById("results");
  const statusEl = document.getElementById("status");
  const submitButton = document.getElementById("submit-button");

  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    data.destination = String(data.destination || "").trim();
    data.days = Number(data.days);
    data.budget = Number(data.budget);

    if (!data.destination) {
      alert("Please enter a destination.");
      return;
    }
    if (!Number.isInteger(data.days) || data.days < 1 || data.days > 30) {
      alert("Please enter days between 1 and 30.");
      return;
    }
    if (!Number.isFinite(data.budget) || data.budget <= 0) {
      alert("Please enter a valid budget in rupees.");
      return;
    }

    submitButton.disabled = true;
    submitButton.innerHTML = "<span>Searching &amp; Generating Itinerary...</span><span>⏳</span>";
    statusEl.textContent = "Processing...";
    results.innerHTML = `
      <div class="empty-state">
        <h3>Planning your journey to ${escapeHtml(data.destination)}...</h3>
        <p>Customizing your day-by-day travel schedule and expense estimates...</p>
      </div>
    `;

    try {
      const response = await fetch(`${API_BASE}/itinerary`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(data)
      });

      if (response.status === 401) {
        clearAuthSession();
        openAuthModal("login");
        showToast("Please log in to generate an itinerary.", "info");
        return;
      }

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload.details || payload.error || `Server returned ${response.status}`);
      }

      const plans = Array.isArray(payload.recommendations) ? payload.recommendations : [];
      if (plans.length === 0) {
        throw new Error(payload.notice || "No itinerary was returned.");
      }

      const notice = payload.notice ? `<div class="alert">${escapeHtml(payload.notice)}</div>` : "";
      results.innerHTML = notice + plans.map((plan, index) => renderPlan(plan, index, payload.source)).join("");
      statusEl.textContent = `${plans.length} plan ready (${payload.source})`;

      // Initialize map & charts for the top plan
      initializeMapAndCharts(plans[0]);

    } catch (error) {
      console.error("Itinerary request failed:", error);
      statusEl.textContent = "Could not generate";
      results.innerHTML = `
        <div class="alert">
          <strong>Could not generate your itinerary.</strong>
          <p>${escapeHtml(error.message)}</p>
          <p>Check that the Flask backend is running at http://127.0.0.1:5000.</p>
        </div>
      `;
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = "<span>Generate my itinerary</span><span class=\"button-arrow\">↗</span>";
    }
  });
}

// ============================================================================
// AI TRAVEL ASSISTANT CHATBOT
// ============================================================================
function setupChatDrawer() {
  const openBtn = document.getElementById("open-chat-btn");
  const closeBtn = document.getElementById("close-chat-btn");
  const overlay = document.getElementById("chat-drawer-overlay");
  const drawer = document.getElementById("chat-drawer");
  const form = document.getElementById("chat-input-form");
  const input = document.getElementById("chat-input");
  const messages = document.getElementById("chat-messages");

  openBtn?.addEventListener("click", openChatDrawer);
  closeBtn?.addEventListener("click", closeChatDrawer);
  overlay?.addEventListener("click", closeChatDrawer);

  // Quick question chips
  document.querySelectorAll(".chat-chips-row .chip-btn").forEach(chip => {
    chip.addEventListener("click", () => {
      const query = chip.getAttribute("data-query");
      if (input) {
        input.value = query;
        form?.dispatchEvent(new Event("submit"));
      }
    });
  });

  form?.addEventListener("submit", async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;

    // Append user message bubble
    appendChatMessage("user", text);
    input.value = "";

    // Show typing bubble
    const typingBubble = appendChatMessage("assistant", "Typing response... ⏳");

    try {
      const payload = {
        message: text,
        conversation_id: AppState.conversationId,
        trip_context: AppState.activeTripPlan ? {
          destination: AppState.activeTripPlan.destination,
          days: AppState.activeTripPlan.duration_days || AppState.activeTripPlan.days,
          budget: AppState.activeTripPlan.budget_amount,
          theme: AppState.activeTripPlan.theme,
          companions: AppState.activeTripPlan.companions
        } : null
      };

      const res = await fetch(`${API_BASE}/chat/message`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Assistant error");

      typingBubble.querySelector(".msg-bubble").innerHTML = formatChatMessage(data.response);
    } catch (err) {
      typingBubble.querySelector(".msg-bubble").textContent = "Sorry, I encountered an issue. " + err.message;
    }
  });
}

function openChatDrawer() {
  document.getElementById("chat-drawer")?.classList.add("active");
  document.getElementById("chat-drawer-overlay")?.classList.add("active");
}

function closeChatDrawer() {
  document.getElementById("chat-drawer")?.classList.remove("active");
  document.getElementById("chat-drawer-overlay")?.classList.remove("active");
}

function appendChatMessage(sender, text) {
  const container = document.getElementById("chat-messages");
  if (!container) return null;

  const msgDiv = document.createElement("div");
  msgDiv.className = `chat-message ${sender}-message`;
  msgDiv.innerHTML = `
    <div class="msg-avatar">${sender === 'user' ? '👤' : '✦'}</div>
    <div class="msg-bubble">${formatChatMessage(text)}</div>
  `;
  container.appendChild(msgDiv);
  container.scrollTop = container.scrollHeight;
  return msgDiv;
}

function formatChatMessage(text) {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br/>');
}

// ============================================================================
// SMART DESTINATION FINDER & COMPARISON
// ============================================================================
function setupSmartFinder() {
  const form = document.getElementById("smart-finder-form");
  const results = document.getElementById("smart-finder-results");
  if (!form || !results) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const budget = Number(document.getElementById("sf-budget").value);
    const days = Number(document.getElementById("sf-days").value);
    const theme = document.getElementById("sf-theme").value;

    const btn = document.getElementById("btn-smart-finder-submit");
    btn.disabled = true;
    btn.innerHTML = "<span>Finding best destinations... ⏳</span>";

    try {
      const res = await fetch(`${API_BASE}/explore/smart-destinations`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ budget, days, theme })
      });
      if (res.status === 401) {
        clearAuthSession();
        openAuthModal("login");
        showToast("Please sign in to discover smart destinations.", "info");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");

      results.innerHTML = `
        <h4 style="margin:20px 0 14px 0; color:var(--text-color, #0f172a);">Top ${data.count} Recommended Destinations:</h4>
        <div class="dataset-dest-grid">
          ${data.recommendations.map(r => `
            <div class="dest-card">
              <div>
                <div class="dest-card-head">
                  <h4>${escapeHtml(r.destination)}</h4>
                  <span class="score">${r.match_score}% Match</span>
                </div>
                <div class="card-meta-tags">
                  <span class="tag">📅 ${r.recommended_days} Days</span>
                  <span class="tag">💰 Est. ${money(r.estimated_total_cost)}</span>
                  <span class="tag">🎯 ${escapeHtml(r.theme)}</span>
                </div>
                <p class="card-summary-snippet">
                  <strong>Top Spots:</strong> ${escapeHtml(Array.isArray(r.attractions) ? r.attractions.slice(0, 3).join(', ') : '')}
                </p>
              </div>
              <div class="card-actions-bar">
                <button class="btn-sm btn-primary btn-plan-fav-dest" data-dest="${escapeHtml(r.destination)}">
                  Plan Trip Here ↗
                </button>
              </div>
            </div>
          `).join("")}
        </div>
      `;

      results.querySelectorAll(".btn-plan-fav-dest").forEach(b => {
        b.addEventListener("click", () => {
          generateDatasetPlanForDestination(b.getAttribute("data-dest"));
        });
      });

    } catch (err) {
      results.innerHTML = `<div class="alert">${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.innerHTML = "<span>Discover Matching Destinations</span> <span>✦</span>";
    }
  });
}

function setupComparison() {
  const form = document.getElementById("compare-form");
  const output = document.getElementById("comparison-output");
  if (!form || !output) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const destination_a = document.getElementById("comp-dest-a").value.trim();
    const destination_b = document.getElementById("comp-dest-b").value.trim();
    const days = Number(document.getElementById("comp-days").value);
    const budget = Number(document.getElementById("comp-budget").value);

    const btn = document.getElementById("btn-compare-submit");
    btn.disabled = true;
    btn.textContent = "Analyzing Destinations...";

    try {
      const res = await fetch(`${API_BASE}/explore/compare`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ destination_a, destination_b, days, budget })
      });
      if (res.status === 401) {
        clearAuthSession();
        openAuthModal("login");
        showToast("Please sign in to compare destinations.", "info");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Comparison failed");

      const a = data.destination_a;
      const b = data.destination_b;

      output.innerHTML = `
        <div class="plan-notice-card" style="margin-top:20px;">
          <strong>Comparison Summary:</strong> ${escapeHtml(data.comparison_summary)}
        </div>

        <div class="comparison-grid">
          <div class="comparison-col">
            <h4>${escapeHtml(a.name)}</h4>
            <div class="card-meta-tags">
              <span class="tag">Estimated Cost: ${money(a.estimated_total)}</span>
              <span class="tag">Per Person: ${money(a.per_person_cost)}</span>
              <span class="tag">📍 Verified Destination</span>
            </div>
            <p><strong>Recommended Attractions (${a.attraction_count}):</strong><br/>
              ${escapeHtml(a.attractions.join(', '))}
            </p>
            <p><strong>Best For:</strong> ${escapeHtml(a.suitability)}</p>
            <button class="btn-sm btn-primary btn-plan-fav-dest" data-dest="${escapeHtml(a.name)}">
              Choose ${escapeHtml(a.name)} ↗
            </button>
          </div>

          <div class="comparison-col">
            <h4>${escapeHtml(b.name)}</h4>
            <div class="card-meta-tags">
              <span class="tag">Estimated Cost: ${money(b.estimated_total)}</span>
              <span class="tag">Per Person: ${money(b.per_person_cost)}</span>
              <span class="tag">📍 Verified Destination</span>
            </div>
            <p><strong>Recommended Attractions (${b.attraction_count}):</strong><br/>
              ${escapeHtml(b.attractions.join(', '))}
            </p>
            <p><strong>Best For:</strong> ${escapeHtml(b.suitability)}</p>
            <button class="btn-sm btn-primary btn-plan-fav-dest" data-dest="${escapeHtml(b.name)}">
              Choose ${escapeHtml(b.name)} ↗
            </button>
          </div>
        </div>
      `;

      output.querySelectorAll(".btn-plan-fav-dest").forEach(btnEl => {
        btnEl.addEventListener("click", () => {
          generateDatasetPlanForDestination(btnEl.getAttribute("data-dest"));
        });
      });

    } catch (err) {
      output.innerHTML = `<div class="alert">${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Compare Destinations ⚖️";
    }
  });
}

// ============================================================================
// AI PACKING CHECKLIST
// ============================================================================
function setupPackingChecklist() {
  const form = document.getElementById("packing-form");
  const container = document.getElementById("checklist-container");
  const grid = document.getElementById("checklist-categories-grid");
  if (!form || !container || !grid) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const destination = document.getElementById("pack-dest").value.trim();
    const days = Number(document.getElementById("pack-days").value);
    const season = document.getElementById("pack-season").value;

    const btn = document.getElementById("btn-pack-generate");
    btn.disabled = true;
    btn.textContent = "Generating Checklist...";

    try {
      const res = await fetch(`${API_BASE}/explore/packing-checklist`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ destination, days, season })
      });
      if (res.status === 401) {
        clearAuthSession();
        openAuthModal("login");
        showToast("Please sign in to generate a packing checklist.", "info");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");

      document.getElementById("checklist-title").textContent = `Packing Checklist for ${destination} (${days} Days · ${season})`;
      container.style.display = "block";

      grid.innerHTML = (data.categories || []).map(cat => `
        <div class="checklist-cat-card">
          <h5>📦 ${escapeHtml(cat.name)}</h5>
          <ul class="checklist-items-list">
            ${(cat.items || []).map(item => `
              <li class="checklist-item">
                <input type="checkbox">
                <span>${escapeHtml(item)}</span>
              </li>
            `).join("")}
          </ul>
        </div>
      `).join("");

      attachChecklistListeners();
      updateChecklistProgress();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Generate Checklist 🎒";
    }
  });

  document.getElementById("btn-reset-checklist")?.addEventListener("click", () => {
    document.querySelectorAll(".checklist-item input[type='checkbox']").forEach(cb => cb.checked = false);
    document.querySelectorAll(".checklist-item").forEach(item => item.classList.remove("packed"));
    updateChecklistProgress();
  });

  document.getElementById("btn-add-custom-item")?.addEventListener("click", () => {
    const itemText = prompt("Enter custom packing item:");
    if (!itemText) return;
    const firstCat = document.querySelector(".checklist-items-list");
    if (firstCat) {
      const li = document.createElement("li");
      li.className = "checklist-item";
      li.innerHTML = `<input type="checkbox"> <span>${escapeHtml(itemText)} (Custom)</span>`;
      firstCat.appendChild(li);
      attachChecklistListeners();
      updateChecklistProgress();
    }
  });
}

function attachChecklistListeners() {
  document.querySelectorAll(".checklist-item input[type='checkbox']").forEach(cb => {
    cb.onchange = () => {
      cb.closest(".checklist-item").classList.toggle("packed", cb.checked);
      updateChecklistProgress();
    };
  });
}

function updateChecklistProgress() {
  const total = document.querySelectorAll(".checklist-item input[type='checkbox']").length;
  const checked = document.querySelectorAll(".checklist-item input[type='checkbox']:checked").length;
  const pct = total === 0 ? 0 : Math.round((checked / total) * 100);

  const fill = document.getElementById("checklist-progress-fill");
  const text = document.getElementById("checklist-progress-text");
  if (fill) fill.style.width = `${pct}%`;
  if (text) text.textContent = `${checked} of ${total} items packed (${pct}%)`;
}

// ============================================================================
// FEEDBACK & RATINGS
// ============================================================================
function setupFeedbackModal() {
  const modal = document.getElementById("feedback-modal-overlay");
  const form = document.getElementById("feedback-form");
  const starsContainer = document.getElementById("star-rating-select");
  const ratingInput = document.getElementById("fb-rating");

  document.getElementById("btn-dashboard-feedback")?.addEventListener("click", () => {
    modal?.classList.add("active");
  });
  document.getElementById("feedback-modal-close")?.addEventListener("click", () => {
    modal?.classList.remove("active");
  });

  // Star selector
  starsContainer?.querySelectorAll(".star-rating-item").forEach(star => {
    star.addEventListener("click", () => {
      const val = Number(star.getAttribute("data-val"));
      ratingInput.value = val;
      starsContainer.querySelectorAll(".star-rating-item").forEach(s => {
        s.classList.toggle("active", Number(s.getAttribute("data-val")) <= val);
      });
    });
  });

  form?.addEventListener("submit", async e => {
    e.preventDefault();
    if (!AppState.currentUser) {
      showToast("Please log in to submit feedback.", "info");
      openAuthModal("login");
      return;
    }

    const destination = document.getElementById("fb-destination").value.trim();
    const rating = Number(document.getElementById("fb-rating").value);
    const review = document.getElementById("fb-review").value.trim();

    try {
      const res = await fetch(`${API_BASE}/feedback`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ destination, rating, review })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit feedback");
      showToast("Thank you for your feedback!", "success");
      modal?.classList.remove("active");
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

// ============================================================================
// PHASE 6: LIGHT AND DARK MODE
// ============================================================================
function initThemeSwitcher() {
  const savedTheme = localStorage.getItem("stp_theme") || "light";
  applyTheme(savedTheme);

  const toggleBtns = document.querySelectorAll("#theme-toggle-btn");
  toggleBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("stp_theme", next);
      showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode`, "info");
    });
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = document.getElementById("theme-switch-icon");
  const text = document.getElementById("theme-switch-text");
  if (icon) icon.textContent = theme === "dark" ? "☀️" : "🌙";
  if (text) text.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
}

// ============================================================================
// SIDEBAR NAVIGATION & INTERACTIONS
// ============================================================================
function setupSidebar() {
  const sidebar = document.getElementById("app-sidebar");
  const collapseBtn = document.getElementById("sidebar-collapse-btn");
  const mobileToggle = document.getElementById("sidebar-mobile-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  const logoutBtn = document.getElementById("nav-side-logout");

  // Desktop collapse toggle
  collapseBtn?.addEventListener("click", () => {
    sidebar?.classList.toggle("collapsed");
  });

  // Mobile drawer open toggle
  mobileToggle?.addEventListener("click", () => {
    sidebar?.classList.remove("collapsed");
    sidebar?.classList.add("mobile-open");
    backdrop?.classList.add("active");
  });

  // Mobile drawer backdrop click to close
  backdrop?.addEventListener("click", () => {
    sidebar?.classList.remove("mobile-open");
    backdrop?.classList.remove("active");
  });

  // Close sidebar drawer when a navigation item is clicked on mobile
  sidebar?.querySelectorAll(".sidebar-item").forEach(item => {
    item.addEventListener("click", () => {
      sidebar?.querySelectorAll(".sidebar-item").forEach(i => i.classList.remove("active"));
      item.classList.add("active");

      if (window.innerWidth <= 992) {
        sidebar?.classList.remove("mobile-open");
        backdrop?.classList.remove("active");
      }
    });
  });

  // Sidebar Logout
  logoutBtn?.addEventListener("click", handleLogout);

  // Assistant link in sidebar
  document.getElementById("nav-side-assistant")?.addEventListener("click", e => {
    e.preventDefault();
    openChatDrawer();
  });
}

// ============================================================================
// INITIALIZATION
// ============================================================================
document.addEventListener("DOMContentLoaded", async () => {
  initThemeSwitcher();
  setupSidebar();
  setupDashboardSearchAndChips();
  setupGlobalRouteInterceptors();
  setupPasswordCriteriaListener();
  setupAuthForms();
  setupEditTripModal();
  setupPlannerForm();
  setupChatDrawer();
  setupSmartFinder();
  setupComparison();
  setupPackingChecklist();
  setupFeedbackModal();
  setupDashboardTabs();
  setupDatasetFilters();

  // Load initial session state & check guards
  await checkAuthSession();
});
