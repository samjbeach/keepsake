// Keeps Keepsake's backups in your own Google Drive. It runs in your Google account:
// paste all of it into a new project at script.google.com and deploy it as a web app.
// The steps are in the README, under "Back up to Google Drive".
//
// Whoever has the web app's address can add a backup to one folder. They can't read
// anything, there or in the rest of your Drive.

const FOLDER = 'Keepsake backups';
const KEEP = 30; // One file a day for each phone, so about a month.

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const text = e.postData.contents, data = JSON.parse(text);
    if (!data || data.format !== 'keepsake' || !Array.isArray(data.items)) throw new Error('That wasn’t a Keepsake backup.');
    lock.waitLock(30000);
    const phone = String(e.parameter.from || 'phone').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12), end = '-' + phone + '.json';
    const name = 'keepsake-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') + end;
    const folder = backupFolder(), today = list(folder.getFilesByName(name))[0];
    if (today) today.setContent(text); else folder.createFile(name, text, 'application/json');
    // Older ones go to the bin, where Drive keeps them for another 30 days.
    const mine = list(folder.getFiles()).filter(f => /^keepsake-\d{4}-\d\d-\d\d-/.test(f.getName()) && f.getName().endsWith(end));
    mine.sort((a, b) => b.getName().localeCompare(a.getName())).slice(KEEP).forEach(f => f.setTrashed(true));
    return reply({ saved: true });
  } catch (error) {
    return reply({ error: String(error && error.message || error) });
  } finally {
    lock.releaseLock();
  }
}

/** What you see if you open the address yourself. */
function doGet() {
  return ContentService.createTextOutput('This is working. Put the address you opened, ending in /exec, into Keepsake’s settings.');
}

// Remembered by id, so you can rename the folder or move it.
function backupFolder() {
  const saved = PropertiesService.getScriptProperties(), id = saved.getProperty('folder');
  if (id) try { const folder = DriveApp.getFolderById(id); if (!folder.isTrashed()) return folder; } catch (gone) { /* Deleted, so make another. */ }
  const made = DriveApp.createFolder(FOLDER);
  saved.setProperty('folder', made.getId());
  return made;
}

function list(files) {
  const all = [];
  while (files.hasNext()) { const file = files.next(); if (!file.isTrashed()) all.push(file); }
  return all;
}

const reply = said => ContentService.createTextOutput(JSON.stringify(said)).setMimeType(ContentService.MimeType.JSON);
