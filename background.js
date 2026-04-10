let isCapturing = true;
let capturedLinks = [];
let alertRules = [];
let blacklist = [];
let badgeCount = 0;

// Load initial state
chrome.storage.local.get(['isCapturing', 'alertRules', 'blacklist', 'badgeCount'], (result) => {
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
});

// Capture payloads for POST requests
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!isCapturing || details.method !== 'POST' || !details.requestBody) return;
    
    // Store temporarily to merge with headers listener later
    // In MV3, we can't easily share state between listeners for the same request ID
    // but we can try to find the link by request ID or just attach it if it's new.
    // For now, let's just store payloads in a map.
    const payload = formatPayload(details.requestBody);
    if (payload) {
      chrome.storage.session.set({ [`payload_${details.requestId}`]: payload });
    }
  },
  { urls: ["<all_urls>"] },
  ["requestBody"]
);

chrome.webRequest.onBeforeSendHeaders.addListener(
  async (details) => {
    if (!isCapturing) return;
    
    // Check Blacklist
    const urlObj = new URL(details.url);
    if (blacklist.some(domain => urlObj.hostname.includes(domain))) return;

    // Ignore internal chrome links
    if (details.url.startsWith('chrome-extension://') || details.url.startsWith('chrome://') || details.url.startsWith('about:')) {
      return;
    }

    // Try to get payload if it exists
    const payloadResult = await chrome.storage.session.get(`payload_${details.requestId}`);
    const payload = payloadResult[`payload_${details.requestId}`] || null;
    if (payload) {
      chrome.storage.session.remove(`payload_${details.requestId}`);
    }

    const linkData = {
      id: Date.now() + Math.random().toString(36).substring(2, 9),
      url: details.url,
      method: details.method,
      type: details.type,
      timestamp: new Date().toLocaleTimeString(),
      tabId: details.tabId,
      payload: payload
    };

    capturedLinks.push(linkData);
    
    // Check alert rules
    checkAlertRules(linkData);

    // Limit memory usage (Optimization: 500 links)
    if (capturedLinks.length > 500) {
      capturedLinks.shift();
    }

    // Notify popup if it's open
    chrome.runtime.sendMessage({ type: 'NEW_LINK', data: linkData }).catch(() => {});
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders"]
);

function formatPayload(requestBody) {
  if (requestBody.raw) {
    return "Binary Data";
  }
  if (requestBody.formData) {
    return JSON.stringify(requestBody.formData);
  }
  return null;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_LINKS') {
    sendResponse({ links: capturedLinks, isCapturing: isCapturing, blacklist: blacklist });
  } else if (message.type === 'TOGGLE_CAPTURE') {
    isCapturing = message.value;
    chrome.storage.local.set({ isCapturing: isCapturing });
    sendResponse({ isCapturing: isCapturing });
  } else if (message.type === 'CLEAR_LINKS') {
    capturedLinks = [];
    sendResponse({ success: true });
  } else if (message.type === 'UPDATE_RULES') {
    alertRules = message.rules;
    sendResponse({ success: true });
  } else if (message.type === 'CLEAR_BADGE') {
    badgeCount = 0;
    chrome.storage.local.set({ badgeCount: 0 });
    updateBadge();
    sendResponse({ success: true });
  } else if (message.type === 'UPDATE_BLACKLIST') {
    blacklist = message.blacklist;
    chrome.storage.local.set({ blacklist: blacklist });
    sendResponse({ success: true });
  }
  return true;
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
