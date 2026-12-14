/**
 * Zenitude Workspace — Browser localStorage Persistence & Sync Engine
 * Keeps birthdays, circle members, chat messages, and memories persistent
 * across page refreshes and serverless cold starts without requiring an external DB.
 */
(function (window) {
  'use strict';

  const KEYS = {
    birthdays: 'zenitude_store_birthdays_v1',
    circleMembers: 'zenitude_store_circle_members_v1',
    messages: 'zenitude_store_messages_v1',
    memories: 'zenitude_store_memories_v1',
    clearedFlags: 'zenitude_store_cleared_v1'
  };

  const MONTH_MAP = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
  };

  function safeRead(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[ZenitudeStore] Could not write to localStorage:', e.message);
      return false;
    }
  }

  function getClearedFlags() {
    return safeRead(KEYS.clearedFlags, {});
  }

  function setExplicitlyCleared(bucket, val) {
    const flags = getClearedFlags();
    flags[bucket] = !!val;
    safeWrite(KEYS.clearedFlags, flags);
  }

  function isExplicitlyCleared(bucket) {
    return !!getClearedFlags()[bucket];
  }

  function getRawList(bucket) {
    const map = {
      birthdays: KEYS.birthdays,
      circleMembers: KEYS.circleMembers,
      messages: KEYS.messages,
      memories: KEYS.memories
    };
    const key = map[bucket];
    if (!key) return [];
    const data = safeRead(key, []);
    return Array.isArray(data) ? data : [];
  }

  function hasNonEmpty(bucket) {
    return getRawList(bucket).length > 0;
  }

  // Backward-compatible alias: true only if non-empty or user explicitly cleared all items
  function hasStored(bucket) {
    return hasNonEmpty(bucket) || isExplicitlyCleared(bucket);
  }

  function normalizeDateStr(dateStr) {
    if (!dateStr) return '01-01';
    let str = String(dateStr).trim().toLowerCase();
    if (!str) return '01-01';

    for (const [mName, mNum] of Object.entries(MONTH_MAP)) {
      const reg = new RegExp('(^|[^a-z])' + mName + '([^a-z]|$)', 'i');
      if (reg.test(str)) {
        const cleaned = str.replace(/(?:st|nd|rd|th)/gi, ' ');
        const nums = cleaned.match(/\d+/g);
        if (nums && nums.length > 0) {
          let day = parseInt(nums[0], 10);
          let year = null;
          if (day > 31) {
            year = day;
            if (nums.length > 1) day = parseInt(nums[1], 10);
          } else if (nums.length > 1) {
            const second = parseInt(nums[1], 10);
            if (second > 31) year = second;
          }
          if (day >= 1 && day <= 31) {
            const mm = String(mNum).padStart(2, '0');
            const dd = String(day).padStart(2, '0');
            return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
          }
        }
      }
    }

    if (str.includes('t')) {
      str = str.split('t')[0];
    }

    if (/^\d{4}$/.test(str)) {
      const p1 = parseInt(str.substring(0, 2), 10);
      const p2 = parseInt(str.substring(2, 4), 10);
      if (p1 >= 1 && p1 <= 12 && p2 >= 1 && p2 <= 31) {
        return String(p1).padStart(2, '0') + '-' + String(p2).padStart(2, '0');
      }
    }

    const parts = str.split(/[-/.\s]+/).filter(Boolean).map(p => parseInt(p, 10)).filter(n => !isNaN(n));
    if (parts.length === 0) return '01-01';

    if (parts.length >= 3) {
      let [p1, p2, p3] = parts;
      let year = null, month, day;
      if (p1 > 31) {
        year = p1;
        if (p2 <= 12 && p3 <= 31) { month = p2; day = p3; }
        else if (p3 <= 12 && p2 <= 31) { month = p3; day = p2; }
        else { month = p2; day = p3; }
      } else if (p3 > 31) {
        year = p3;
        if (p1 > 12 && p2 <= 12) { day = p1; month = p2; }
        else if (p2 > 12 && p1 <= 12) { month = p1; day = p2; }
        else { day = p1; month = p2; }
      } else {
        month = p1; day = p2;
      }
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const mm = String(month).padStart(2, '0');
        const dd = String(day).padStart(2, '0');
        return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
      }
    } else if (parts.length === 2) {
      let [p1, p2] = parts;
      let month, day;
      if (p1 > 12 && p2 <= 12) { day = p1; month = p2; }
      else if (p2 > 12 && p1 <= 12) { month = p1; day = p2; }
      else { month = p1; day = p2; }
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      }
    }

    return '01-01';
  }

  function calculateDaysUntil(dateStr) {
    if (!dateStr) return 999;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const norm = normalizeDateStr(dateStr);
    const parts = norm.split('-').map(Number);
    let month, day;
    if (parts.length === 3) {
      month = parts[1];
      day = parts[2];
    } else if (parts.length === 2) {
      month = parts[0];
      day = parts[1];
    } else {
      return 999;
    }

    let nextBday = new Date(today.getFullYear(), month - 1, day);
    nextBday.setHours(0, 0, 0, 0);
    if (nextBday < today) {
      nextBday.setFullYear(today.getFullYear() + 1);
    }
    const diffTime = nextBday - today;
    return Math.round(diffTime / (1000 * 60 * 60 * 24));
  }

  function nextLocalId(items) {
    let maxId = 0;
    for (const item of items) {
      const n = Number(item && item.id);
      if (Number.isFinite(n) && n > maxId) maxId = n;
    }
    return Math.max(Date.now(), maxId + 1);
  }

  // ===== BIRTHDAYS =====
  function getBirthdays() {
    const list = getRawList('birthdays');
    return list
      .map(b => ({
        ...b,
        date: normalizeDateStr(b.date),
        days_until: calculateDaysUntil(b.date),
        reminder_enabled: b.reminder_enabled !== undefined ? (b.reminder_enabled ? 1 : 0) : 1,
        remind_days_before: b.remind_days_before !== undefined ? Number(b.remind_days_before) : 2,
        recipients: Array.isArray(b.recipients) ? b.recipients : []
      }))
      .sort((a, b) => a.days_until - b.days_until);
  }

  function setBirthdays(list, options = {}) {
    const clean = (Array.isArray(list) ? list : []).map(b => ({
      id: b.id,
      name: b.name,
      email: b.email || null,
      date: normalizeDateStr(b.date),
      remind_days_before: b.remind_days_before !== undefined ? Number(b.remind_days_before) : 2,
      photo: b.photo || null,
      notes: b.notes || null,
      reminder_enabled: b.reminder_enabled !== undefined ? (b.reminder_enabled ? 1 : 0) : 1,
      recipients: Array.isArray(b.recipients) ? b.recipients : []
    }));
    safeWrite(KEYS.birthdays, clean);
    if (clean.length > 0) {
      setExplicitlyCleared('birthdays', false);
    } else if (options.explicitClear) {
      setExplicitlyCleared('birthdays', true);
    }
    return getBirthdays();
  }

  function upsertBirthday(record) {
    const list = getRawList('birthdays');
    const targetId = record.id !== undefined && record.id !== null && record.id !== '' ? String(record.id) : null;
    const idx = targetId ? list.findIndex(item => String(item.id) === targetId) : -1;
    const normalized = {
      id: idx >= 0 ? list[idx].id : (record.id || nextLocalId(list)),
      name: String(record.name || '').trim(),
      email: record.email ? String(record.email).trim() : null,
      date: normalizeDateStr(record.date),
      remind_days_before: record.remind_days_before !== undefined ? Number(record.remind_days_before) : 2,
      photo: record.photo !== undefined ? record.photo : (idx >= 0 ? list[idx].photo : null),
      notes: record.notes ? String(record.notes).trim() : null,
      reminder_enabled: record.reminder_enabled !== undefined ? (record.reminder_enabled ? 1 : 0) : 1,
      recipients: Array.isArray(record.recipients) ? record.recipients : (idx >= 0 ? (list[idx].recipients || []) : [])
    };
    if (idx >= 0) {
      list[idx] = normalized;
    } else {
      list.push(normalized);
    }
    setBirthdays(list);
    return {
      ...normalized,
      days_until: calculateDaysUntil(normalized.date)
    };
  }

  function mergeImportedBirthdays(importedList) {
    const list = getRawList('birthdays');
    for (const item of importedList) {
      if (!item || !item.name || !item.date) continue;
      const cleanName = String(item.name).trim();
      const cleanEmail = item.email ? String(item.email).trim() : null;
      const existingIdx = list.findIndex(b => {
        const sameName = b.name && b.name.trim().toLowerCase() === cleanName.toLowerCase();
        const sameEmail = cleanEmail && b.email && b.email.trim().toLowerCase() === cleanEmail.toLowerCase();
        return sameName || sameEmail;
      });
      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          email: cleanEmail || list[existingIdx].email || null,
          date: normalizeDateStr(item.date),
          remind_days_before: item.remind_days_before ? Number(item.remind_days_before) : (item.advance_days ? Number(item.advance_days) : 2),
          notes: item.notes !== undefined && item.notes !== null ? String(item.notes).trim() : list[existingIdx].notes,
          reminder_enabled: item.reminder_enabled !== undefined ? (item.reminder_enabled ? 1 : 0) : 1
        };
      } else {
        list.push({
          id: nextLocalId(list),
          name: cleanName,
          email: cleanEmail,
          date: normalizeDateStr(item.date),
          remind_days_before: item.remind_days_before ? Number(item.remind_days_before) : (item.advance_days ? Number(item.advance_days) : 2),
          photo: item.photo || null,
          notes: item.notes ? String(item.notes).trim() : null,
          reminder_enabled: item.reminder_enabled !== undefined ? (item.reminder_enabled ? 1 : 0) : 1,
          recipients: Array.isArray(item.recipients) ? item.recipients : []
        });
      }
    }
    return setBirthdays(list);
  }

  function deleteBirthday(id) {
    const list = getRawList('birthdays');
    const filtered = list.filter(b => String(b.id) !== String(id));
    setBirthdays(filtered, { explicitClear: filtered.length === 0 });
  }

  // ===== CIRCLE MEMBERS =====
  function getCircleMembers() {
    const list = getRawList('circleMembers');
    return [...list].sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));
  }

  function setCircleMembers(list, options = {}) {
    const clean = (Array.isArray(list) ? list : []).map(m => ({
      id: m.id,
      name: m.name || null,
      email: String(m.email || '').trim(),
      created_at: m.created_at || new Date().toISOString()
    })).filter(m => m.email);
    safeWrite(KEYS.circleMembers, clean);
    if (clean.length > 0) {
      setExplicitlyCleared('circleMembers', false);
    } else if (options.explicitClear) {
      setExplicitlyCleared('circleMembers', true);
    }
    return getCircleMembers();
  }

  function upsertCircleMembers(entries) {
    const list = getRawList('circleMembers');
    for (const entry of entries) {
      if (!entry || !entry.email || !String(entry.email).includes('@')) continue;
      const email = String(entry.email).trim();
      const name = entry.name ? String(entry.name).trim() : null;
      const idx = list.findIndex(m => m.email.toLowerCase() === email.toLowerCase());
      if (idx >= 0) {
        list[idx] = { ...list[idx], name };
      } else {
        list.push({
          id: entry.id || nextLocalId(list),
          name,
          email,
          created_at: new Date().toISOString()
        });
      }
    }
    return setCircleMembers(list);
  }

  function deleteCircleMember(id) {
    const list = getRawList('circleMembers');
    const filtered = list.filter(m => String(m.id) !== String(id));
    setCircleMembers(filtered, { explicitClear: filtered.length === 0 });
  }

  // ===== MESSAGES (with 72-hour auto-purge) =====
  function parseMsgDate(dateString) {
    if (!dateString) return new Date();
    const s = String(dateString);
    const normalized = s.includes('T') ? s : s.replace(' ', 'T') + 'Z';
    const d = new Date(normalized);
    return isNaN(d.getTime()) ? new Date() : d;
  }

  function getMessages() {
    const list = getRawList('messages');
    const cutoff = Date.now() - (3 * 24 * 60 * 60 * 1000);
    const active = list.filter(m => parseMsgDate(m.created_at).getTime() >= cutoff);
    if (active.length !== list.length) {
      safeWrite(KEYS.messages, active);
    }
    return active.sort((a, b) => parseMsgDate(a.created_at) - parseMsgDate(b.created_at));
  }

  function setMessages(list, options = {}) {
    const clean = (Array.isArray(list) ? list : []).map(m => ({
      id: m.id,
      sender_name: m.sender_name,
      message_text: m.message_text,
      reply_to_id: m.reply_to_id || null,
      reply_to_name: m.reply_to_name || null,
      reply_to_text: m.reply_to_text || null,
      created_at: m.created_at || new Date().toISOString()
    }));
    safeWrite(KEYS.messages, clean);
    if (clean.length > 0) {
      setExplicitlyCleared('messages', false);
    } else if (options.explicitClear) {
      setExplicitlyCleared('messages', true);
    }
    return getMessages();
  }

  function addMessage(msg) {
    const list = getMessages();
    const record = {
      id: msg.id || nextLocalId(list),
      sender_name: msg.sender_name || msg.name,
      message_text: msg.message_text || msg.message,
      reply_to_id: msg.reply_to_id || null,
      reply_to_name: msg.reply_to_name || null,
      reply_to_text: msg.reply_to_text || null,
      created_at: msg.created_at || new Date().toISOString()
    };
    list.push(record);
    setMessages(list);
    return record;
  }

  function deleteMessage(id) {
    const list = getMessages();
    const filtered = list.filter(m => String(m.id) !== String(id));
    setMessages(filtered, { explicitClear: filtered.length === 0 });
  }

  function clearMessages() {
    setMessages([], { explicitClear: true });
  }

  // ===== MEMORIES =====
  function getMemories() {
    const list = getRawList('memories');
    return [...list].sort((a, b) => parseMsgDate(b.created_at) - parseMsgDate(a.created_at));
  }

  function setMemories(list, options = {}) {
    const clean = (Array.isArray(list) ? list : []).map(m => ({
      id: m.id,
      title: m.title,
      category: m.category || 'celebrations',
      caption: m.caption || '',
      author_name: m.author_name || 'Circle Member',
      date_str: m.date_str || '',
      photo_data: m.photo_data || null,
      badge_tag: m.badge_tag || 'TEAM HIGHLIGHT',
      created_at: m.created_at || new Date().toISOString()
    }));
    safeWrite(KEYS.memories, clean);
    if (clean.length > 0) {
      setExplicitlyCleared('memories', false);
    } else if (options.explicitClear) {
      setExplicitlyCleared('memories', true);
    }
    return getMemories();
  }

  function addMemory(mem) {
    const list = getRawList('memories');
    const record = {
      id: mem.id || nextLocalId(list),
      title: mem.title,
      category: mem.category || 'celebrations',
      caption: mem.caption || '',
      author_name: mem.author_name || 'Circle Member',
      date_str: mem.date_str || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      photo_data: mem.photo_data || null,
      badge_tag: mem.badge_tag || 'TEAM HIGHLIGHT',
      created_at: mem.created_at || new Date().toISOString()
    };
    list.unshift(record);
    setMemories(list);
    return record;
  }

  function deleteMemory(id) {
    const list = getRawList('memories');
    const filtered = list.filter(m => String(m.id) !== String(id));
    setMemories(filtered, { explicitClear: filtered.length === 0 });
  }

  function purgeMemories(daysOrAll) {
    if (daysOrAll === 'all') {
      setMemories([], { explicitClear: true });
      return;
    }
    const days = parseInt(daysOrAll, 10) || 30;
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    const list = getRawList('memories');
    const filtered = list.filter(m => parseMsgDate(m.created_at).getTime() >= cutoff);
    setMemories(filtered, { explicitClear: filtered.length === 0 });
  }

  // ===== IMAGE HELPER (Resizes avatar photos so they fit comfortably in localStorage) =====
  function fileToResizedDataUrl(file, maxDim = 360, quality = 0.82) {
    return new Promise((resolve) => {
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rawUrl = ev.target.result;
        const img = new Image();
        img.onload = () => {
          try {
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (err) {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  // ===== SERVER RE-HYDRATION (keeps ephemeral Vercel server warm instance synced for email dispatch) =====
  async function syncBirthdaysToServer(apiFetchFn) {
    const localList = getBirthdays();
    if (localList.length === 0) return [];
    const res = await apiFetchFn('/api/birthdays/bulk-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birthdays: localList })
    });
    if (res && res.ok) {
      const fresh = await apiFetchFn('/api/birthdays');
      if (fresh && fresh.ok && Array.isArray(fresh.data) && fresh.data.length > 0) {
        const merged = localList.map(lb => {
          const match = fresh.data.find(sb => sb.name && lb.name && sb.name.toLowerCase() === lb.name.toLowerCase());
          return match ? { ...lb, id: match.id, photo: lb.photo || match.photo || null } : lb;
        });
        return setBirthdays(merged);
      }
    }
    return localList;
  }

  async function syncCircleMembersToServer(apiFetchFn) {
    const localMembers = getCircleMembers();
    if (localMembers.length === 0) return [];
    const rawText = localMembers
      .map(m => (m.name ? `${m.name}, ${m.email}` : m.email))
      .join('\n');
    const res = await apiFetchFn('/api/circle-members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_text: rawText })
    });
    if (res && res.ok) {
      const fresh = await apiFetchFn('/api/circle-members');
      if (fresh && fresh.ok && Array.isArray(fresh.data) && fresh.data.length > 0) {
        return setCircleMembers(fresh.data);
      }
    }
    return localMembers;
  }

  window.ZenitudeStore = {
    hasStored,
    hasNonEmpty,
    isExplicitlyCleared,
    normalizeDateStr,
    calculateDaysUntil,
    fileToResizedDataUrl,
    getBirthdays,
    setBirthdays,
    upsertBirthday,
    mergeImportedBirthdays,
    deleteBirthday,
    getCircleMembers,
    setCircleMembers,
    upsertCircleMembers,
    deleteCircleMember,
    getMessages,
    setMessages,
    addMessage,
    deleteMessage,
    clearMessages,
    getMemories,
    setMemories,
    addMemory,
    deleteMemory,
    purgeMemories,
    syncBirthdaysToServer,
    syncCircleMembersToServer
  };
})(window);
