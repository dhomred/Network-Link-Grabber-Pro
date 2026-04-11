let allLinks = [];
let auditLogs = [];
let currentFilter = 'all';
let searchQuery = '';
let regexMode = false;
let groupingMode = false;
let currentTabId = null;
let isCapturing = true;
let alertRules = [];
let blacklist = [];
let currentLang = 'ar';
let isDarkMode = false;

// Translations
const translations = {
  ar: {
    appTitle: "Network Link Grabber Pro",
    stopCapture: "إيقاف التسجيل",
    startCapture: "بدء التسجيل",
    clearLogs: "مسح السجل",
    settingsTitle: "الإعدادات",
    darkMode: "الوضع المظلم",
    language: "اللغة",
    searchPlaceholder: "ابحث عن دومين، كلمة، أو توكن في الرابط...",
    groupByDomain: "تجميع حسب الدومين",
    manageBlacklist: "إدارة الاستثناءات",
    blacklistTitle: "قائمة الاستثناءات (Blacklist)",
    blacklistPlaceholder: "أدخل الدومين (مثلاً: facebook.com)...",
    add: "إضافة",
    alertRulesTitle: "قواعد التنبيه",
    alertKeywordPlaceholder: "الكلمة المفتاحية (مثلاً: token)...",
    sound: "صوت",
    notification: "إشعار",
    badge: "شارة",
    addRule: "إضافة قاعدة",
    filterAll: "الكل",
    filterImages: "صور",
    filterMedia: "فيديو & صوت",
    filterOther: "أخرى",
    colType: "النوع",
    colUrl: "الرابط",
    colTime: "الوقت",
    colActions: "إجراءات",
    totalCount: "العدد الإجمالي:",
    exportTxt: "تصدير TXT",
    exportCsv: "تصدير CSV",
    copyUrl: "رابط",
    copyCurl: "cURL",
    copyJson: "JSON",
    copyPayload: "Payload",
    unknown: "غير معروف",
    auditLogTitle: "سجل العمليات (Audit Log)",
    auditAction: "العملية",
    auditTime: "الوقت",
    clearAudit: "مسح السجل"
  },
  en: {
    appTitle: "Network Link Grabber Pro",
    stopCapture: "Stop Recording",
    startCapture: "Start Recording",
    clearLogs: "Clear Logs",
    settingsTitle: "Settings",
    darkMode: "Dark Mode",
    language: "Language",
    searchPlaceholder: "Search domain, keyword, or token in URL...",
    groupByDomain: "Group by Domain",
    manageBlacklist: "Manage Blacklist",
    blacklistTitle: "Blacklist",
    blacklistPlaceholder: "Enter domain (e.g., facebook.com)...",
    add: "Add",
    alertRulesTitle: "Alert Rules",
    alertKeywordPlaceholder: "Keyword (e.g., token)...",
    sound: "Sound",
    notification: "Notification",
    badge: "Badge",
    addRule: "Add Rule",
    filterAll: "All",
    filterImages: "Images",
    filterMedia: "Video & Audio",
    filterOther: "Other",
    colType: "Type",
    colUrl: "URL",
    colTime: "Time",
    colActions: "Actions",
    totalCount: "Total Count:",
    exportTxt: "Export TXT",
    exportCsv: "Export CSV",
    copyUrl: "URL",
    copyCurl: "cURL",
    copyJson: "JSON",
    copyPayload: "Payload",
    unknown: "Unknown",
    auditLogTitle: "Audit Log",
    auditAction: "Action",
    auditTime: "Time",
    clearAudit: "Clear Log"
  }
};

// UI Elements
const linkTableBody = document.getElementById('linkTableBody');
const searchInput = document.getElementById('searchInput');
const regexModeInput = document.getElementById('regexMode');
const filterBtns = document.querySelectorAll('.filter-btn');
const toggleBtn = document.getElementById('toggleBtn');
const clearBtn = document.getElementById('clearBtn');
const exportTxt = document.getElementById('exportTxt');
const exportCsv = document.getElementById('exportCsv');
const totalCount = document.getElementById('totalCount');
const groupingBtn = document.getElementById('groupingBtn');
const blacklistBtn = document.getElementById('blacklistBtn');
const blacklistPanel = document.getElementById('blacklistPanel');
const alertsPanel = document.getElementById('alertsPanel');
const toggleAlertsBtn = document.getElementById('toggleAlertsBtn');
const blacklistInput = document.getElementById('blacklistInput');
const addBlacklist = document.getElementById('addBlacklist');
const blacklistList = document.getElementById('blacklistList');

// Settings Elements
const settingsBtn = document.getElementById('settingsBtn');
const settingsPanel = document.getElementById('settingsPanel');
const closeSettings = document.getElementById('closeSettings');
const darkModeToggle = document.getElementById('darkModeToggle');
const languageSelect = document.getElementById('languageSelect');

// Alert Elements
const alertKeyword = document.getElementById('alertKeyword');
const soundAlert = document.getElementById('soundAlert');
const notificationAlert = document.getElementById('notificationAlert');
const badgeAlert = document.getElementById('badgeAlert');
const addAlertRule = document.getElementById('addAlertRule');
const activeRulesList = document.getElementById('activeRulesList');

// Audit Elements
const auditLogBtn = document.getElementById('auditLogBtn');
const auditPanel = document.getElementById('auditPanel');
const auditTableBody = document.getElementById('auditTableBody');
const clearAuditBtn = document.getElementById('clearAuditBtn');

// Initialize
function init() {
  chrome.storage.local.get(['language', 'darkMode', 'alertRules'], (result) => {
    if (result.language) {
      currentLang = result.language;
      languageSelect.value = currentLang;
    }
    if (result.darkMode !== undefined) {
      isDarkMode = result.darkMode;
      darkModeToggle.checked = isDarkMode;
      updateTheme();
    }
    if (result.alertRules) {
      alertRules = result.alertRules;
    }
    
    updateLanguage();
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        currentTabId = tabs[0].id;
        
        // Request links only for THIS tab
        chrome.runtime.sendMessage({ type: 'GET_LINKS', tabId: currentTabId }, (response) => {
          if (response) {
            allLinks = response.links;
            auditLogs = response.auditLogs || [];
            isCapturing = response.isCapturing;
            blacklist = response.blacklist || [];
            updateToggleBtn();
            renderLinks();
            renderBlacklist();
            renderAlertRules();
            renderAuditLogs();
            chrome.runtime.sendMessage({ type: 'CLEAR_BADGE' });
          }
        });
      }
    });
  });
}

// Update UI Language
function updateLanguage() {
  const lang = translations[currentLang];
  document.body.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (lang[key]) {
      el.textContent = lang[key];
    }
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (lang[key]) {
      el.placeholder = lang[key];
    }
  });

  if (toggleAlertsBtn) {
    const icon = toggleAlertsBtn.querySelector('.icon');
    const langText = lang['alertRulesTitle'] || 'Alert Rules';
    toggleAlertsBtn.innerHTML = `<span>${langText}</span> <span class="icon">${icon ? icon.innerHTML : '▼'}</span>`;
  }

  updateToggleBtn();
  renderLinks();
}

// Update Theme
function updateTheme() {
  document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
}

// Toggle Panels
blacklistBtn.addEventListener('click', () => {
  const isVisible = blacklistPanel.style.display === 'block';
  blacklistPanel.style.display = isVisible ? 'none' : 'block';
  blacklistBtn.classList.toggle('primary', !isVisible);
  if (!isVisible) {
    alertsPanel.style.display = 'none';
    toggleAlertsBtn.classList.remove('active');
    toggleAlertsBtn.classList.remove('primary');
    auditPanel.style.display = 'none';
    auditLogBtn.classList.remove('primary');
  }
});

toggleAlertsBtn.addEventListener('click', () => {
  const isVisible = alertsPanel.style.display === 'block';
  alertsPanel.style.display = isVisible ? 'none' : 'block';
  toggleAlertsBtn.classList.toggle('active', !isVisible);
  toggleAlertsBtn.classList.toggle('primary', !isVisible);
  if (!isVisible) {
    blacklistPanel.style.display = 'none';
    blacklistBtn.classList.remove('primary');
    auditPanel.style.display = 'none';
    auditLogBtn.classList.remove('primary');
  }
});

auditLogBtn.addEventListener('click', () => {
  const isVisible = auditPanel.style.display === 'block';
  auditPanel.style.display = isVisible ? 'none' : 'block';
  auditLogBtn.classList.toggle('primary', !isVisible);
  if (!isVisible) {
    blacklistPanel.style.display = 'none';
    blacklistBtn.classList.remove('primary');
    alertsPanel.style.display = 'none';
    toggleAlertsBtn.classList.remove('active');
    toggleAlertsBtn.classList.remove('primary');
  }
});

// Settings Handlers
settingsBtn.addEventListener('click', () => {
  settingsPanel.style.display = 'flex';
});

closeSettings.addEventListener('click', () => {
  settingsPanel.style.display = 'none';
});

settingsPanel.addEventListener('click', (e) => {
  if (e.target === settingsPanel) settingsPanel.style.display = 'none';
});

darkModeToggle.addEventListener('change', (e) => {
  isDarkMode = e.target.checked;
  chrome.storage.local.set({ darkMode: isDarkMode }, () => {
    updateTheme();
  });
});

languageSelect.addEventListener('change', (e) => {
  currentLang = e.target.value;
  chrome.storage.local.set({ language: currentLang }, () => {
    updateLanguage();
  });
});

// Render Alert Rules
function renderAlertRules() {
  activeRulesList.innerHTML = '';
  alertRules.forEach((rule, index) => {
    const chip = document.createElement('div');
    chip.className = 'rule-chip';
    let icons = '';
    if (rule.sound) icons += '🔊';
    if (rule.notification) icons += '🔔';
    if (rule.badge) icons += '🔢';
    chip.innerHTML = `<span>${rule.keyword}</span><div class="rule-icons">${icons}</div><span class="remove-rule" data-index="${index}">×</span>`;
    activeRulesList.appendChild(chip);
  });
}

// Render Audit Logs
function renderAuditLogs() {
  if (!auditTableBody) return;
  auditTableBody.innerHTML = '';
  auditLogs.forEach(log => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight: 600; color: var(--primary);">${log.action}</td>
      <td style="font-size: 0.75rem;">${log.details}</td>
      <td style="white-space: nowrap; font-size: 0.7rem; color: var(--text-muted);">${log.timestamp}</td>
    `;
    auditTableBody.appendChild(tr);
  });
}

clearAuditBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_AUDIT' }, () => {
    auditLogs = [];
    renderAuditLogs();
  });
});

// Add Alert Rule
addAlertRule.addEventListener('click', () => {
  const keyword = alertKeyword.value.trim();
  if (!keyword) return;
  const newRule = {
    keyword: keyword,
    sound: soundAlert.checked,
    notification: notificationAlert.checked,
    badge: badgeAlert.checked
  };
  alertRules.push(newRule);
  chrome.storage.local.set({ alertRules: alertRules }, () => {
    alertKeyword.value = '';
    renderAlertRules();
    chrome.runtime.sendMessage({ type: 'UPDATE_RULES', rules: alertRules });
  });
});

// Remove Alert Rule
activeRulesList.addEventListener('click', (e) => {
  if (e.target.classList.contains('remove-rule')) {
    const index = parseInt(e.target.dataset.index);
    alertRules.splice(index, 1);
    chrome.storage.local.set({ alertRules: alertRules }, () => {
      renderAlertRules();
      chrome.runtime.sendMessage({ type: 'UPDATE_RULES', rules: alertRules });
    });
  }
});

// Helper to get enhanced type based on extension
function getEnhancedType(link) {
  const url = link.url.toLowerCase();
  
  // Video Extensions
  const videoExts = ['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.3gp', '.m3u8', '.ts'];
  if (videoExts.some(ext => url.includes(ext)) || link.type === 'media') return 'media';
  
  // Audio Extensions
  const audioExts = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac'];
  if (audioExts.some(ext => url.includes(ext))) return 'media';
  
  // Image Extensions
  const imageExts = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.bmp', '.ico'];
  if (imageExts.some(ext => url.includes(ext)) || link.type === 'image') return 'image';
  
  // Document & Files
  const docExts = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip', '.rar', '.7z', '.exe', '.msi', '.apk', '.dmg', '.iso'];
  if (docExts.some(ext => url.includes(ext))) return 'file';
  
  // API / Data
  const apiTypes = ['xmlhttprequest', 'fetch', 'websocket'];
  if (apiTypes.includes(link.type) || url.includes('.json') || url.includes('.xml')) return 'api';
  
  return link.type;
}

// Render Links
function renderLinks() {
  let filteredLinks = allLinks.filter(link => {
    const enhancedType = getEnhancedType(link);
    
    let matchesSearch = false;
    if (regexMode && searchQuery) {
      try {
        const re = new RegExp(searchQuery, 'i');
        matchesSearch = re.test(link.url);
      } catch (e) {
        matchesSearch = link.url.toLowerCase().includes(searchQuery.toLowerCase());
      }
    } else {
      matchesSearch = link.url.toLowerCase().includes(searchQuery.toLowerCase());
    }

    let matchesType = true;
    if (currentFilter === 'image') matchesType = enhancedType === 'image';
    else if (currentFilter === 'media') matchesType = enhancedType === 'media';
    else if (currentFilter === 'xmlhttprequest') matchesType = enhancedType === 'api';
    else if (currentFilter === 'script') matchesType = link.type === 'script';
    else if (currentFilter === 'stylesheet') matchesType = link.type === 'stylesheet';
    else if (currentFilter === 'other') matchesType = !['image', 'media', 'api', 'script', 'stylesheet'].includes(enhancedType);

    return matchesSearch && matchesType;
  });

  linkTableBody.innerHTML = '';

  if (groupingMode) {
    const groups = {};
    filteredLinks.forEach(link => {
      try {
        const domain = new URL(link.url).hostname;
        if (!groups[domain]) groups[domain] = [];
        groups[domain].push(link);
      } catch (e) {
        const unknownLabel = translations[currentLang].unknown;
        if (!groups[unknownLabel]) groups[unknownLabel] = [];
        groups[unknownLabel].push(link);
      }
    });

    Object.keys(groups).sort().forEach(domain => {
      const headerTr = document.createElement('tr');
      headerTr.innerHTML = `<td colspan="4" class="group-header">${domain} (${groups[domain].length})</td>`;
      linkTableBody.appendChild(headerTr);
      groups[domain].slice().reverse().forEach(link => {
        linkTableBody.appendChild(createLinkRow(link));
      });
    });
  } else {
    filteredLinks.slice().reverse().forEach(link => {
      linkTableBody.appendChild(createLinkRow(link));
    });
  }
  totalCount.textContent = filteredLinks.length;
}

function createLinkRow(link) {
  const tr = document.createElement('tr');
  const lang = translations[currentLang];
  const enhancedType = getEnhancedType(link);
  const status = (link.statusCode !== null && link.statusCode !== undefined) ? link.statusCode : '---';
  let statusClass = 'status-default';
  if (status >= 200 && status < 300) statusClass = 'status-success';
  else if (status >= 400) statusClass = 'status-error';
  else if (status >= 300 && status < 400) statusClass = 'status-redirect';

  const payloadBtn = link.payload ? `<button class="copy-btn" data-type="payload" data-id="${link.id}">${lang.copyPayload}</button>` : '';
  tr.innerHTML = `
    <td style="width: 80px;"><span class="badge ${enhancedType}">${enhancedType}</span></td>
    <td style="width: 60px;"><span class="status-code ${statusClass}">${status}</span></td>
    <td class="url-cell" title="${link.url}">${link.url}</td>
    <td style="width: 90px; color: var(--text-muted); font-size: 0.7rem;">${link.timestamp}</td>
    <td style="width: 210px;">
      <div class="copy-matrix">
        <button class="copy-btn" data-type="url" data-id="${link.id}">${lang.copyUrl}</button>
        <button class="copy-btn" data-type="curl" data-id="${link.id}">${lang.copyCurl}</button>
        <button class="copy-btn" data-type="json" data-id="${link.id}">${lang.copyJson}</button>
        ${payloadBtn}
      </div>
    </td>
  `;
  return tr;
}

// Search Handler
searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderLinks();
});

regexModeInput.addEventListener('change', (e) => {
  regexMode = e.target.checked;
  renderLinks();
});

// Grouping Toggle
groupingBtn.addEventListener('click', () => {
  groupingMode = !groupingMode;
  groupingBtn.classList.toggle('primary', groupingMode);
  renderLinks();
});

// Blacklist Logic
addBlacklist.addEventListener('click', () => {
  const domain = blacklistInput.value.trim();
  if (domain && !blacklist.includes(domain)) {
    blacklist.push(domain);
    chrome.runtime.sendMessage({ type: 'UPDATE_BLACKLIST', blacklist: blacklist }, () => {
      blacklistInput.value = '';
      renderBlacklist();
    });
  }
});

function renderBlacklist() {
  blacklistList.innerHTML = '';
  blacklist.forEach((domain, index) => {
    const chip = document.createElement('div');
    chip.className = 'rule-chip';
    chip.innerHTML = `<span>${domain}</span><span class="remove-blacklist" data-index="${index}" style="cursor: pointer; color: white; font-weight: bold;">×</span>`;
    blacklistList.appendChild(chip);
  });
}

blacklistList.addEventListener('click', (e) => {
  if (e.target.classList.contains('remove-blacklist')) {
    const index = parseInt(e.target.dataset.index);
    blacklist.splice(index, 1);
    chrome.runtime.sendMessage({ type: 'UPDATE_BLACKLIST', blacklist: blacklist }, () => {
      renderBlacklist();
    });
  }
});

// Capture Toggle
toggleBtn.addEventListener('click', () => {
  isCapturing = !isCapturing;
  chrome.runtime.sendMessage({ type: 'SET_CAPTURING', isCapturing: isCapturing }, () => {
    updateToggleBtn();
  });
});

function updateToggleBtn() {
  const lang = translations[currentLang];
  if (isCapturing) {
    toggleBtn.textContent = lang.stopCapture;
    toggleBtn.classList.add('primary');
  } else {
    toggleBtn.textContent = lang.startCapture;
    toggleBtn.classList.remove('primary');
  }
}

// Clear Logs
clearBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_LINKS', tabId: currentTabId }, () => {
    allLinks = [];
    renderLinks();
  });
});

// Filter Handlers
filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.type;
    renderLinks();
  });
});

// Copy Logic
linkTableBody.addEventListener('click', (e) => {
  if (e.target.classList.contains('copy-btn')) {
    const type = e.target.dataset.type;
    const id = e.target.dataset.id;
    const link = allLinks.find(l => l.id === id);
    if (!link) return;
    let textToCopy = '';
    if (type === 'url') textToCopy = link.url;
    else if (type === 'curl') textToCopy = `curl '${link.url}'`;
    else if (type === 'json') textToCopy = JSON.stringify(link, null, 2);
    else if (type === 'payload') textToCopy = link.payload || '';
    
    navigator.clipboard.writeText(textToCopy).then(() => {
      const originalText = e.target.textContent;
      e.target.textContent = '✅';
      setTimeout(() => { e.target.textContent = originalText; }, 1000);
    });
  } else if (e.target.classList.contains('url-cell')) {
    const url = e.target.childNodes[0].textContent.trim();
    window.open(url, '_blank');
  }
});

// Export Logic
exportTxt.addEventListener('click', () => {
  const content = allLinks.map(l => l.url).join('\n');
  downloadFile(content, 'links.txt', 'text/plain');
});

exportCsv.addEventListener('click', () => {
  const content = 'Type,URL,Time\n' + allLinks.map(l => `${l.type},"${l.url}",${l.timestamp}`).join('\n');
  downloadFile(content, 'links.csv', 'text/csv');
});

function downloadFile(content, fileName, contentType) {
  const a = document.createElement('a');
  const file = new Blob([content], { type: contentType });
  a.href = URL.createObjectURL(file);
  a.download = fileName;
  a.click();
}

// Listen for updates from background
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'NEW_LINK') {
    // ONLY add if it's for THIS tab
    if (message.targetTabId === currentTabId) {
      allLinks.unshift(message.link);
      renderLinks();
    }
  } else if (message.type === 'NEW_AUDIT_LOG') {
    auditLogs.unshift(message.log);
    if (auditLogs.length > 100) auditLogs.pop();
    renderAuditLogs();
  }
});

init();
