let allLinks = [];
let currentFilter = 'all';
let searchQuery = '';
let regexMode = false;
let groupingMode = false;
let isCapturing = true;
let alertRules = [];
let blacklist = [];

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
const blacklistInput = document.getElementById('blacklistInput');
const addBlacklist = document.getElementById('addBlacklist');
const blacklistList = document.getElementById('blacklistList');

// Alert Elements
const alertKeyword = document.getElementById('alertKeyword');
const soundAlert = document.getElementById('soundAlert');
const notificationAlert = document.getElementById('notificationAlert');
const badgeAlert = document.getElementById('badgeAlert');
const addAlertRule = document.getElementById('addAlertRule');
const activeRulesList = document.getElementById('activeRulesList');

// Initialize
function init() {
  chrome.runtime.sendMessage({ type: 'GET_LINKS' }, (response) => {
    if (response) {
      allLinks = response.links;
      isCapturing = response.isCapturing;
      blacklist = response.blacklist || [];
      updateToggleBtn();
      renderLinks();
      renderBlacklist();
      
      // Clear badge count when popup is opened
      chrome.runtime.sendMessage({ type: 'CLEAR_BADGE' });
    }
  });

  // Load alert rules
  chrome.storage.local.get(['alertRules'], (result) => {
    if (result.alertRules) {
      alertRules = result.alertRules;
      renderAlertRules();
    }
  });
}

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

    chip.innerHTML = `
      <span>${rule.keyword}</span>
      <div class="rule-icons">${icons}</div>
      <span class="remove-rule" data-index="${index}">×</span>
    `;
    activeRulesList.appendChild(chip);
  });
}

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

// Render Links with Filters, Regex, and Grouping
function renderLinks() {
  let filteredLinks = allLinks.filter(link => {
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
    if (currentFilter === 'image') {
      matchesType = link.type === 'image';
    } else if (currentFilter === 'media') {
      matchesType = link.type === 'media' || link.type === 'websocket';
    } else if (currentFilter === 'xmlhttprequest') {
      matchesType = link.type === 'xmlhttprequest' || link.type === 'fetch';
    } else if (currentFilter === 'script') {
      matchesType = link.type === 'script';
    } else if (currentFilter === 'stylesheet') {
      matchesType = link.type === 'stylesheet';
    } else if (currentFilter === 'other') {
      matchesType = !['image', 'media', 'websocket', 'xmlhttprequest', 'fetch', 'script', 'stylesheet'].includes(link.type);
    }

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
        if (!groups['Unknown']) groups['Unknown'] = [];
        groups['Unknown'].push(link);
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
  const payloadHtml = link.payload ? `<span class="payload-text" title='${link.payload}'>Payload: ${link.payload}</span>` : '';
  
  tr.innerHTML = `
    <td><span class="badge ${link.type}">${link.type}</span></td>
    <td class="url-cell" title="${link.url}">
      ${link.url}
      ${payloadHtml}
    </td>
    <td style="width: 90px;">${link.timestamp}</td>
    <td>
      <div class="copy-matrix">
        <button class="copy-btn" data-type="url" data-id="${link.id}">رابط</button>
        <button class="copy-btn" data-type="curl" data-id="${link.id}">cURL</button>
        <button class="copy-btn" data-type="json" data-id="${link.id}">JSON</button>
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
blacklistBtn.addEventListener('click', () => {
  blacklistPanel.style.display = blacklistPanel.style.display === 'none' ? 'block' : 'none';
});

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
    chip.innerHTML = `
      <span>${domain}</span>
      <span class="remove-blacklist" data-index="${index}" style="cursor: pointer; color: var(--danger); font-weight: bold;">×</span>
    `;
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

// Filter Handler
filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.type;
    renderLinks();
  });
});

// Toggle Capture
toggleBtn.addEventListener('click', () => {
  isCapturing = !isCapturing;
  chrome.runtime.sendMessage({ type: 'TOGGLE_CAPTURE', value: isCapturing }, (response) => {
    isCapturing = response.isCapturing;
    updateToggleBtn();
  });
});

function updateToggleBtn() {
  if (isCapturing) {
    toggleBtn.textContent = 'إيقاف التسجيل';
    toggleBtn.className = 'btn danger';
  } else {
    toggleBtn.textContent = 'بدء التسجيل';
    toggleBtn.className = 'btn primary';
  }
}

// Clear Links
clearBtn.addEventListener('click', () => {
  if (confirm('هل أنت متأكد من مسح جميع الروابط؟')) {
    chrome.runtime.sendMessage({ type: 'CLEAR_LINKS' }, (response) => {
      if (response.success) {
        allLinks = [];
        renderLinks();
      }
    });
  }
});

// Copy Handler
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('copy-btn')) {
    const type = e.target.dataset.type;
    const id = e.target.dataset.id;
    const link = allLinks.find(l => l.id === id);
    if (!link) return;

    let copyText = '';
    if (type === 'url') {
      copyText = link.url;
    } else if (type === 'curl') {
      copyText = `curl -X ${link.method} "${link.url}"`;
    } else if (type === 'json') {
      copyText = JSON.stringify(link, null, 2);
    }

    navigator.clipboard.writeText(copyText).then(() => {
      const originalText = e.target.textContent;
      e.target.textContent = '✓';
      setTimeout(() => e.target.textContent = originalText, 1000);
    });
  }
  if (e.target.classList.contains('url-cell')) {
    const url = e.target.title;
    window.open(url, '_blank');
  }
});

// Export TXT
exportTxt.addEventListener('click', () => {
  const content = allLinks.map(l => l.url).join('\n');
  downloadFile(content, 'links.txt', 'text/plain');
});

// Export CSV
exportCsv.addEventListener('click', () => {
  const headers = 'Type,URL,Time,Payload\n';
  const content = allLinks.map(l => `"${l.type}","${l.url.replace(/"/g, '""')}","${l.timestamp}","${(l.payload || '').replace(/"/g, '""')}"`).join('\n');
  downloadFile(headers + content, 'links.csv', 'text/csv');
});

function downloadFile(content, fileName, contentType) {
  const a = document.createElement('a');
  const file = new Blob([content], { type: contentType });
  a.href = URL.createObjectURL(file);
  a.download = fileName;
  a.click();
}

// Listen for new links from background
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'NEW_LINK') {
    allLinks.push(message.data);
    if (allLinks.length > 500) allLinks.shift();
    renderLinks();
  }
});

init();
