let isCapturing = true;
let capturedLinksByTab = {}; // New structure: { tabId: [links] }
let alertRules = [];
let blacklist = [];
let autoBlocklist = [];
let badgeCount = 0;
let auditLogs = [];
let pendingLinks = new Map();

// Load blocklist.txt
fetch(chrome.runtime.getURL('blocklist.txt'))
  .then(response => response.text())
  .then(text => {
    autoBlocklist = text.split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'));
    console.log('Auto Blocklist Loaded:', autoBlocklist.length, 'domains');
  })
  .catch(err => console.error('Error loading blocklist.txt:', err));

// Load initial state
chrome.storage.local.get(['isCapturing', 'alertRules', 'blacklist', 'badgeCount', 'capturedLinksByTab', 'auditLogs'], (result) => {
  if (result.isCapturing !== undefined) {
    isCapturing = result.isCapturing;
  }
  if (result.alertRules) {
    alertRules = result.alertRules;
  }
  if (result.blacklist) {
    blacklist = result.blacklist;
  }
  if (result.badgeCount) {
    badgeCount = result.badgeCount;
    updateBadge();
  }
  if (result.capturedLinksByTab) {
    capturedLinksByTab = result.capturedLinksByTab;
  }
  if (result.auditLogs) {
    auditLogs = result.auditLogs;
  } else {
    addAuditLog('Extension Initialized', 'System - Isolation Mode Active');
  }
});

function addAuditLog(action, details = '') {
  const logEntry = {
    id: Date.now() + Math.random().toString(36).substring(2, 5),
    timestamp: new Date().toLocaleString(),
    action: action,
    details: details
  };
  auditLogs.unshift(logEntry);
  if (auditLogs.length > 100) auditLogs.pop(); // Limit to 100 entries
  chrome.storage.local.set({ auditLogs: auditLogs });
  chrome.runtime.sendMessage({ type: 'NEW_AUDIT_LOG', log: logEntry }).catch(() => {});
}

// Capture payloads for POST requests
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!isCapturing) return;

    // 1. Initial Check: Manual & Auto Blocklist
    const urlObj = new URL(details.url);
    const hostname = urlObj.hostname.toLowerCase();
    if (blacklist.some(d => hostname.includes(d.toLowerCase())) || autoBlocklist.some(d => hostname.includes(d.toLowerCase()))) return;
    
    // 2. Ignore internal links
    if (details.url.startsWith('chrome') || details.url.startsWith('about:')) return;

    // 3. Start Link Data object
    const linkData = {
      id: Date.now() + Math.random().toString(36).substring(2, 7),
      url: details.url,
      method: details.method,
      type: details.type,
      timestamp: new Date().toLocaleTimeString(),
      tabId: details.tabId,
      payload: null,
      statusCode: null
    };

    // 4. Capture Payload if POST
    if (details.method === 'POST' && details.requestBody) {
      linkData.payload = formatPayload(details.requestBody);
    }

    // 5. Save in memory map for next stages
    pendingLinks.set(details.requestId, linkData);
  },
  { urls: ["<all_urls>"] },
  ["requestBody"]
);

// We no longer need onBeforeSendHeaders for simple link capture
// It was causing async delays with storage.session

// Capture status code at HeadersReceived (Most reliable)
chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (!isCapturing) return;
    const linkData = pendingLinks.get(details.requestId);
    if (linkData) {
      linkData.statusCode = details.statusCode;
      // We don't add yet, wait for completion or just add now? 
      // Let's add now to be fast, but onCompleted is safer for final status
    }
  },
  { urls: ["<all_urls>"] }
);

// Final check and add
chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (!isCapturing) return;
    const linkData = pendingLinks.get(details.requestId);
    if (linkData) {
      linkData.statusCode = details.statusCode || linkData.statusCode;
      addCapturedLink(linkData, details.tabId);
      pendingLinks.delete(details.requestId);
    }
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onBeforeRedirect.addListener(
  (details) => {
    if (!isCapturing) return;
    const linkData = pendingLinks.get(details.requestId);
    if (linkData) {
      linkData.statusCode = details.statusCode;
      addCapturedLink(linkData, details.tabId);
      // We don't delete yet because a redirect starts a new request ID usually? 
      // Actually in Chrome, a redirect keeps the same requestId but triggers new events.
      // But we want to log the redirect itself.
      pendingLinks.delete(details.requestId);
    }
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    // Even on error, we might want to log it with status 0 or error code
    const linkData = pendingLinks.get(details.requestId);
    if (linkData) {
      linkData.statusCode = "Error";
      addCapturedLink(linkData, details.tabId);
      pendingLinks.delete(details.requestId);
    }
  },
  { urls: ["<all_urls>"] }
);

function addCapturedLink(linkData, tabId) {
  if (!capturedLinksByTab[tabId]) {
    capturedLinksByTab[tabId] = [];
  }
  
  // Avoid duplicates (sometimes listeners fire multiple times)
  const isDuplicate = capturedLinksByTab[tabId].some(l => l.id === linkData.id);
  if (isDuplicate) return;

  capturedLinksByTab[tabId].unshift(linkData);
  
  // Check alert rules
  checkAlertRules(linkData);

  // Limit memory usage (Optimization: 200 links per tab)
  if (capturedLinksByTab[tabId].length > 200) {
    capturedLinksByTab[tabId].pop();
  }

  // Persist isolated links
  chrome.storage.local.set({ capturedLinksByTab: capturedLinksByTab });

  // Notify popup
  chrome.runtime.sendMessage({ type: 'NEW_LINK', link: linkData, targetTabId: tabId }).catch(() => {});
}

function formatPayload(requestBody) {
  if (requestBody.raw) {
    try {
      const decoder = new TextDecoder('utf-8');
      const parts = requestBody.raw.map(part => {
        if (part.bytes) return decoder.decode(part.bytes);
        return "[Binary]";
      });
      const fullBody = parts.join('');
      // Try to parse as JSON for better display
      try {
        return JSON.stringify(JSON.parse(fullBody), null, 2);
      } catch (e) {
        return fullBody;
      }
    } catch (e) {
      return "Binary Data";
    }
  }
  if (requestBody.formData) {
    return JSON.stringify(requestBody.formData, null, 2);
  }
  return null;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_LINKS') {
    const tabId = message.tabId;
    const links = capturedLinksByTab[tabId] || [];
    sendResponse({ links: links, isCapturing: isCapturing, blacklist: blacklist, auditLogs: auditLogs });
  } else if (message.type === 'SET_CAPTURING' || message.type === 'TOGGLE_CAPTURE') {
    isCapturing = message.isCapturing !== undefined ? message.isCapturing : message.value;
    chrome.storage.local.set({ isCapturing: isCapturing });
    addAuditLog(isCapturing ? 'Capture Started' : 'Capture Stopped', 'User toggled record button');
    sendResponse({ isCapturing: isCapturing });
  } else if (message.type === 'CLEAR_LINKS') {
    const tabId = message.tabId;
    if (tabId) {
      capturedLinksByTab[tabId] = [];
      chrome.storage.local.set({ capturedLinksByTab: capturedLinksByTab });
      addAuditLog('Links Cleared', `User wiped logs for Tab: ${tabId}`);
    }
    sendResponse({ success: true });
  } else if (message.type === 'UPDATE_RULES') {
    alertRules = message.rules;
    chrome.storage.local.set({ alertRules: alertRules });
    addAuditLog('Rules Updated', `New rule count: ${alertRules.length}`);
    sendResponse({ success: true });
  } else if (message.type === 'CLEAR_BADGE') {
    badgeCount = 0;
    chrome.storage.local.set({ badgeCount: 0 });
    updateBadge();
    sendResponse({ success: true });
  } else if (message.type === 'UPDATE_BLACKLIST') {
    blacklist = message.blacklist;
    chrome.storage.local.set({ blacklist: blacklist });
    addAuditLog('Blacklist Updated', `Domains: ${blacklist.join(', ')}`);
    sendResponse({ success: true });
  } else if (message.type === 'LOG_ACTION') {
    addAuditLog(message.action, message.details);
    sendResponse({ success: true });
  } else if (message.type === 'CLEAR_AUDIT') {
    auditLogs = [];
    chrome.storage.local.set({ auditLogs: [] });
    addAuditLog('Audit Log Cleared', 'User reset all history logs');
    sendResponse({ success: true });
  }
  return true;
});

// Auto-cleanup closed tabs
chrome.tabs.onRemoved.addListener((tabId) => {
  if (capturedLinksByTab[tabId]) {
    delete capturedLinksByTab[tabId];
    chrome.storage.local.set({ capturedLinksByTab: capturedLinksByTab });
    console.log(`Cleanup: Removed data for closed tab ${tabId}`);
  }
});

function checkAlertRules(link) {
  console.log('Checking alert rules for:', link.url);
  console.log('Active rules:', alertRules);
  alertRules.forEach(rule => {
    if (link.url.toLowerCase().includes(rule.keyword.toLowerCase())) {
      console.log('Alert matched for rule:', rule.keyword);
      executeAlert(rule, link);
    }
  });
}

function executeAlert(rule, link) {
  console.log('Executing alert for rule:', rule.keyword);
  // 1. Notification Alert
  if (rule.notification) {
    chrome.notifications.create({
      type: 'basic',
      // Data URI for a small placeholder icon to avoid failure if icon.png is missing
      iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      title: 'رابط مكتشف!',
      message: `تم العثور على: ${rule.keyword}\nالرابط: ${link.url.substring(0, 50)}...`,
      priority: 2
    }, (id) => {
      if (chrome.runtime.lastError) {
        console.error('Notification Error:', chrome.runtime.lastError.message);
      } else {
        console.log('Notification created with ID:', id);
      }
    });
  }

  // 2. Sound Alert
  if (rule.sound) {
    console.log('Sound alert requested (not fully implemented in SW)');
    // Try TTS as a workaround for sound in Service Worker
    chrome.tts.speak('Found matched link: ' + rule.keyword, { rate: 1.0 });
  }

  // 3. Badge Alert
  if (rule.badge) {
    badgeCount++;
    console.log('Updating badge count to:', badgeCount);
    chrome.storage.local.set({ badgeCount: badgeCount });
    updateBadge();
  }
}

function updateBadge() {
  if (badgeCount > 0) {
    chrome.action.setBadgeText({ text: badgeCount.toString() });
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}
