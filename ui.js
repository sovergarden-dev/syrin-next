(() => {
  'use strict';
  const labels = {
    sourceTab: ['Tab video đang điều khiển', 'Video tab to control'], refreshTabs: ['Làm mới danh sách tab', 'Refresh video tabs'],
    chooseSource: ['Chọn tab video', 'Choose a video tab'],
    downloadCollected: ['Tải clip đã chọn hoặc tất cả', 'Download selected clips or all'], downloadsStarted: ['Đã gửi yêu cầu tải. Xem trạng thái bên dưới.', 'Downloads requested. Track their status below.'],
    sourceChanged: ['Danh sách đã thay đổi. Làm mới rồi chọn lại.', 'The collection changed. Refresh and select again.'],
    allFolders: ['Tất cả thư mục', 'All folders'], folder: ['Thư mục', 'Folder'], note: ['Ghi chú', 'Note'],
    moveUp: ['Lên', 'Up'], moveDown: ['Xuống', 'Down'], previousPage: ['Trang trước', 'Previous page'], nextPage: ['Trang sau', 'Next page'],
    playlist: ['Playlist', 'Playlist'], stopPlaylist: ['Dừng playlist', 'Stop playlist'],
    skipCurrentAuthor: ['Bỏ qua tác giả trên tab đã chọn', 'Skip the author on the selected tab'],
    skipAuthorAction: ['Bỏ qua tác giả này', 'Skip this author'],
    platformUnavailable: ['Bật và cấp quyền cho các nền tảng trong playlist trước.', 'Enable and allow the playlist platforms first.'],
    enableExtension: ['Bật Syrin Next trước khi phát playlist.', 'Enable Syrin Next before starting a playlist.'],

    'navigation-failed': ['Không chuyển được clip. Thử Tiếp theo.', 'Could not advance. Try Next clip.'],
    drag: ['Kéo để di chuyển', 'Drag to move'], marathon: ['Marathon tác giả', 'Author marathon'], volume: ['Âm lượng', 'Volume'],
    volDown: ['Giảm âm lượng', 'Decrease volume'], volUp: ['Tăng âm lượng', 'Increase volume'],
    shuffle: ['Phát ngẫu nhiên', 'Shuffle'], playlistLoop: ['Lặp playlist', 'Repeat playlist'],
    clearList: ['Xóa danh sách', 'Clear list'],
    playAll: ['Phát tất cả', 'Play all'],
    eyebrow: ['XEM THEO CÁCH CỦA BẠN', 'YOUR NEXT, YOUR CHOICE'],
    tagline: ['Xem liền mạch. Chủ động chọn nội dung.', 'Keep watching. Choose what stays.'],
    enabled: ['Kích hoạt Syrin Next', 'Enable Syrin Next'],
    autoNext: ['Tự lướt hết clip', 'Advance after each clip'],
    autoNextShort: ['Tự lướt', 'Auto-next'],
    adSkip: ['Bỏ qua Reel được tài trợ', 'Skip sponsored Reels'],
    backgroundPlay: ['Tiếp tục phát khi đổi tab', 'Keep playing when switching tabs'],
    next: ['Clip tiếp theo', 'Next clip'], previous: ['Clip trước', 'Previous clip'], pip: ['Phát nổi', 'Picture-in-Picture'], download: ['Tải clip', 'Download clip'],
    settings: ['Cài đặt & thư viện', 'Settings & library'], navSettings: ['Điều hướng cài đặt', 'Settings navigation'],
    diagnostics: ['Sao chép chẩn đoán', 'Copy diagnostics'], copied: ['Đã sao chép bản đã ẩn thông tin riêng tư.', 'Copied with private details omitted.'],
    help: ['Hướng dẫn', 'Help'],
    snooze: ['Tạm ngừng tự lướt 15 phút', 'Pause auto-next for 15 minutes'], resume: ['Tiếp tục tự lướt', 'Resume auto-next'],
    snoozeRemaining: ['Tạm ngừng tự lướt (còn {minutes} phút)', 'Auto-next paused ({minutes} min left)'],
    snoozeActive: ['Đang tạm ngừng tự lướt (còn {minutes} phút).', 'Auto-next is paused ({minutes} min remaining).'],
    ready: ['Đang tự lướt', 'Auto-next is ready'], advancing: ['Đang chuyển clip', 'Moving to the next clip'], off: ['Tự lướt đang tắt', 'Auto-next is off'],
    buffering: ['Đang chờ video tiếp tục phát', 'Waiting for playback to continue'],
    'ads-only': ['Chỉ bỏ qua Reel được tài trợ', 'Skipping sponsored Reels only'],
    typing: ['Giữ clip khi bạn đang gõ', 'Holding the clip while you type'], held: ['Đang giữ clip', 'Holding this clip'], blocking: ['Đang xử lý chặn Facebook', 'Handling Facebook blocking'],
    waiting: ['Đang chờ video', 'Waiting for a video'], snoozed: ['Đã tạm ngừng tự lướt', 'Auto-next is paused'], unsupported: ['Mở Facebook Reels để bắt đầu', 'Open Facebook Reels to get started'], reconnect: ['Tải lại trang để kết nối Syrin Next', 'Reload the page to connect Syrin Next'],
    skipBadgeBlocked: ['Tự lướt: Tác giả trong danh sách bỏ qua', 'Skipping an author on your skip list'],
    skipBadgeKeyword: ['Tự lướt: Tiêu đề khớp từ khóa bỏ qua', 'Skipping a clip matching a skipped keyword'],
    skipBadgeAd: ['Tự lướt: Quảng cáo / Được tài trợ', 'Skipping a sponsored clip'],
    skipBadgeSeen: ['Tự lướt: Clip đã xem', 'Skipping a clip you already watched'],
    viewing: ['Xem video', 'Watching'], platforms: ['Nền tảng', 'Platforms'], advanced: ['Nâng cao', 'Advanced'], library: ['Thư viện', 'Library'], data: ['Dữ liệu & chẩn đoán', 'Data & diagnostics'],
    core: ['Trải nghiệm chính', 'Primary experience'], experimental: ['Thử nghiệm', 'Experimental'], permissionDenied: ['Chưa được cấp quyền. Tùy chọn vẫn tắt.', 'Permission was not granted. The option remains off.'],
    language: ['Ngôn ngữ', 'Language'], automatic: ['Theo trình duyệt', 'Browser language'], hud: ['Thanh điều khiển trên video', 'On-video toolbar'], shortcuts: ['Phím tắt Alt + Shift', 'Alt + Shift shortcuts'],
    liteMode: ['Giảm tác vụ phụ', 'Reduce optional activity'], liteHint: ['Ẩn thanh công cụ và dừng thu thập link; PiP đang mở vẫn bám clip.', 'Hide the toolbar and stop link collection; active PiP still follows the clip.'],
    holdFast: ['Giữ chuột để phát nhanh 2×', 'Hold the video to play at 2×'], showSkipBadge: ['Hiện lý do tự chuyển clip', 'Show why a clip was skipped'],
    endOffset: ['Thời điểm chuyển so với cuối clip (giây)', 'Offset from the end of the clip (seconds)'], endHint: ['0: xem hết. Số âm: chuyển sớm. Số dương: chờ thêm.', '0: watch to the end. Negative: earlier. Positive: wait longer.'],
    skipSeen: ['Ghi nhớ và bỏ qua clip đã xem', 'Remember and skip watched clips'], seenHint: ['Chỉ ghi lịch sử mới khi bật tùy chọn này.', 'New viewing history is recorded only while this is enabled.'],
    durFilter: ['Lọc theo thời lượng', 'Filter by duration'], durMin: ['Bỏ clip ngắn hơn (giây)', 'Skip shorter than (seconds)'], durMax: ['Bỏ clip dài hơn (giây)', 'Skip longer than (seconds)'], introSkip: ['Tua qua phần đầu (giây)', 'Skip the intro (seconds)'],
    copyrightMutedSkip: ['Bỏ clip có thông báo âm thanh bị gỡ', 'Skip clips with removed-audio notices'],
    advancedLibrary: ['Bật công cụ thư viện nâng cao', 'Enable advanced library tools'], advancedHint: ['Marathon, playlist, thư mục và các bộ lọc bổ sung.', 'Marathon, playlists, folders and additional filters.'],
    collectDownloads: ['Thu thập link cho tải hàng loạt', 'Collect links for bulk downloads'], collectHint: ['Tắt mặc định. Danh sách chỉ tồn tại trong tab đang xem.', 'Off by default. The collection belongs to the current viewing tab.'],
    bulkLimit: ['Giới hạn danh sách tải', 'Download collection limit'], fileTemplate: ['Mẫu tên file', 'Filename template'],
    fileTemplateHint: ['Biến hỗ trợ: {site}, {author}/{tacgia}, {title}/{tieude}, {date}/{ngay}, {id}.', 'Placeholders: {site}, {author}/{tacgia}, {title}/{tieude}, {date}/{ngay}, {id}.'],
    fileTemplatePlaceholder: ['{site} - {tacgia} - {tieude} - {ngay}', '{site} - {author} - {title} - {date}'],
    downloadsAllowed: ['Đã cấp quyền tải video', 'Downloads allowed'],
    exportBackup: ['Xuất bản sao trước nâng cấp', 'Export the pre-upgrade backup'],
    fullBackup: ['Sao lưu cục bộ', 'Local backup'],
    backupHint: ['File chứa cài đặt, thư viện, lịch sử đã xem và nhật ký chặn. Giữ file riêng; không gửi kèm báo lỗi.', 'The file contains settings, library data, viewing history and block history. Keep it private; do not attach it to a bug report.'],
    exportFullBackup: ['Xuất bản sao đầy đủ', 'Export full backup'], importFullBackup: ['Chọn bản sao để khôi phục', 'Choose a backup to restore'], exportRecovery: ['Xuất bản trước lần khôi phục', 'Export the pre-restore copy'],
    restorePreview: ['Xem trước khôi phục', 'Restore preview'], applyRestore: ['Áp dụng bản sao', 'Apply backup'], retryRestore: ['Tiếp tục khôi phục', 'Resume restore'],
    cancelPendingRestore: ['Dừng lần khôi phục chưa xong', 'Cancel the incomplete restore'], restoreCancelled: ['Đã dừng khôi phục và trả lại cài đặt trước đó.', 'Restore cancelled and previous settings restored.'],
    restoreSummary: ['Bản sao lúc {date}: {favorites} yêu thích, {authors} tác giả bỏ qua, {keywords} từ khóa, {seen} clip đã xem và {blockHistory} mục nhật ký chặn.', 'Backup from {date}: {favorites} {favorites|favorite|favorites}, {authors} skipped {authors|author|authors}, {keywords} {keywords|keyword|keywords}, {seen} watched {seen|clip|clips} and {blockHistory} block-history {blockHistory|entry|entries}.'],
    restoreHint: ['Cài đặt sẽ được thay bằng bản sao. Các danh sách được gộp; mục đã có trên máy được giữ nguyên. Nhật ký nhập lại không chặn hay bỏ chặn tài khoản Facebook. Một bản trước khôi phục được giữ trên máy.', 'Settings will be replaced by the backup. Lists are merged; existing local entries are kept. Imported history never blocks or unblocks a Facebook account. A pre-restore copy stays on this device.'],
    restorePermissions: ['Các nền tảng cần cấp quyền lại sẽ được tắt: {sites}.', 'Platforms that need permission again will remain off: {sites}.'],
    restored: ['Đã khôi phục. Tải lại các tab video để dùng đầy đủ cài đặt vừa nhập.', 'Restored. Reload video tabs to apply all imported preferences.'],
    restorePending: ['Khôi phục chưa hoàn tất. Bản trước khôi phục đã được giữ; bấm Tiếp tục khôi phục để thử lại.', 'Restore is incomplete. The pre-restore copy is retained; select Resume restore to retry.'],
    invalidBackup: ['File không phải bản sao đầy đủ được hỗ trợ. File chỉ chứa thư viện cần nhập ở mục Thư viện.', 'This is not a supported full backup. Import library-only files in the Library section.'],
    backupTooLarge: ['Bản sao vượt giới hạn 2 MB. Dùng xuất thư viện hoặc giữ nguyên bản cài hiện tại.', 'The backup exceeds 2 MB. Use library export or keep the current installation.'],
    recoveryUnavailable: ['Chưa thể tạo bản trước khôi phục. Xuất dữ liệu hiện tại trước khi thử lại.', 'The pre-restore copy could not be prepared. Export the current data before retrying.'],
    importedHistory: ['Lịch sử nhập lại', 'Imported history'],
    blockVerified: ['Đã xác nhận', 'Confirmed'],
    retainedData: ['Dọn dữ liệu lưu trên máy', 'Manage retained local data'], dataGroup: ['Nhóm dữ liệu', 'Data group'],
    retainedHint: ['Xuất bản sao nếu cần giữ dữ liệu. Xóa nhóm đã chọn không bỏ chặn ai trên Facebook và không xóa bản sao trong nhóm khác hoặc file đã xuất.', 'Export a backup if you need to keep the data. Deleting the selected group never unblocks anyone on Facebook or removes copies in other groups or exported files.'],
    restoreBackup: ['Bản trước lần khôi phục', 'Pre-restore copy'], deleteRetained: ['Xóa nhóm đã chọn', 'Delete selected group'],
    cleanupSummary: ['{count} mục trong nhóm đã chọn.', '{count} {count|entry|entries} in the selected group.'],
    cleanupEmpty: ['Nhóm này không có dữ liệu trên máy.', 'This group has no retained data on this device.'],
    cleanupProtected: ['Hoàn tất hoặc dừng lần khôi phục chưa xong trước khi xóa dữ liệu này.', 'Complete or cancel the incomplete restore before deleting this data.'],
    cleanupConfirm: ['Xóa {count} mục thuộc “{group}” khỏi tiện ích trên máy này? Không thể hoàn tác thao tác xóa. Các nhóm khác và danh sách chặn trên Facebook được giữ nguyên.', 'Delete {count} {count|entry|entries} from “{group}” in this installation? This deletion cannot be undone. Other groups and your Facebook block list are unchanged.'],
    cleanupChanged: ['Dữ liệu đã thay đổi. Xem lại nhóm rồi xác nhận xóa lần nữa.', 'The data changed. Review the group and confirm deletion again.'],
    cleanupDone: ['Đã xóa nhóm dữ liệu đã chọn trên máy.', 'The selected local data group was deleted.'],
    legacyBackup: ['Dữ liệu Auto Next trước nâng cấp', 'Auto Next data before upgrade'],
    downloads: ['Tải video', 'Downloads'], allowDownloads: ['Cho phép tải video', 'Allow video downloads'], downloadPermission: ['Quyền tải chỉ được xin khi bạn bật tính năng này.', 'Download permission is requested only when you enable this feature.'],
    playbackTools: ['Điều khiển phát bổ sung', 'Additional playback controls'],
    bulkDownloads: ['Tải hàng loạt', 'Bulk downloads'],
    primaryHint: ['Tự lướt và bỏ quảng cáo hoạt động riêng. Tạm ngừng sẽ dừng cả hai.', 'Auto-next and ad skipping work independently. Pausing stops both.'],
    favorites: ['Yêu thích', 'Favorites'], skipAuthors: ['Bỏ qua tác giả', 'Skip authors'], blockHistory: ['Nhật ký chặn Facebook', 'Facebook block history'],
    empty: ['Chưa có mục nào.', 'Nothing here yet.'], export: ['Xuất JSON', 'Export JSON'], import: ['Nhập JSON', 'Import JSON'], remove: ['Xóa', 'Remove'], save: ['Lưu', 'Save'],
    openFacebook: ['Quản lý chặn trên Facebook', 'Manage blocking on Facebook'], historyHint: ['Lịch sử nhập lại được đánh dấu riêng và chưa được kiểm tra lại trên Facebook. Quản lý trạng thái hiện tại trên Facebook.', 'Imported history is labeled separately and has not been rechecked on Facebook. Manage the current state on Facebook.'],
    inProgress: ['Đang tải', 'In progress'], complete: ['Hoàn tất', 'Complete'], failed: ['Thất bại', 'Failed'], cancelled: ['Đã hủy', 'Cancelled'], cancel: ['Hủy', 'Cancel'],
    clearSeen: ['Xóa lịch sử đã xem', 'Clear viewing history'], clearSeenConfirm: ['Xóa lịch sử clip đã xem và danh sách clip đã tải trên máy này? Không thể hoàn tác.', 'Clear watched-clip history and downloaded-clip tracking on this device? This cannot be undone.'],
    clearLog: ['Xóa nhật ký hoạt động', 'Clear activity log'], clearLogConfirm: ['Xóa toàn bộ nhật ký chẩn đoán trên máy này? Không thể hoàn tác.', 'Clear all diagnostic activity records on this device? This cannot be undone.'],
    reset: ['Khôi phục cài đặt mặc định', 'Reset settings'], resetHint: ['Giữ lại yêu thích và các danh sách đã lưu.', 'Keeps favorites and saved lists.'],
    privacy: ['Quyền riêng tư', 'Privacy'], debug: ['Nhật ký gỡ lỗi', 'Debug logging'], sync: ['Đồng bộ', 'Sync'], retrySync: ['Thử đồng bộ lại', 'Retry sync'],
    synced: ['Đã lưu vào Chrome Sync', 'Saved to Chrome Sync'], localOnly: ['Đã lưu trên máy; chưa đồng bộ', 'Saved locally; not synced'], pending: ['Đang chờ dữ liệu đồng bộ đầy đủ', 'Waiting for the complete sync snapshot'],
    syncCapacity: ['Đã lưu trên máy; dữ liệu vượt dung lượng đồng bộ', 'Saved locally; data exceeds sync capacity'], syncUpgrade: ['Cập nhật Syrin Next trên các máy khác để tiếp tục đồng bộ', 'Update Syrin Next on your other devices to continue syncing'],
    saved: ['Đã lưu.', 'Saved.'], error: ['Thao tác chưa hoàn tất. Vui lòng thử lại.', 'The operation did not finish. Please try again.'], invalidFile: ['File JSON không hợp lệ.', 'Invalid JSON file.'],
    block: ['Chặn trên Facebook', 'Block on Facebook'],
    more: ['Công cụ khác', 'More tools'], speed: ['Tốc độ', 'Speed'], loop: ['Lặp clip', 'Repeat clip'], copyLink: ['Sao chép link', 'Copy link'], minimize: ['Thu gọn', 'Minimize'], expand: ['Mở thanh điều khiển', 'Expand toolbar'],
    search: ['Tìm theo tên hoặc ghi chú', 'Search by title or note'], keyword: ['Từ khóa cần bỏ qua', 'Keyword to skip'], add: ['Thêm', 'Add'],
    title: ['Cài đặt Syrin Next', 'Syrin Next settings'],
    publicNote: ['Facebook được ưu tiên. Các nền tảng khác cần kiểm thử beta thực tế.', 'Facebook comes first. Other platforms require live beta verification.']
  };
  function text(settings, key, values = {}) {
    const pair = labels[key];
    let value = pair ? SyrinNext.text(settings, ...pair) : key;
    value = value.replace(/\{([a-zA-Z0-9_]+)\|([^|}]*)\|([^}]*)\}/g, (_, name, singular, plural) => Number(values[name]) === 1 ? singular : plural);
    for (const [name, replacement] of Object.entries(values)) value = value.replaceAll(`{${name}}`, String(replacement));
    return value;
  }
  function translate(root, settings) {
    for (const element of root.querySelectorAll('[data-i18n]')) element.textContent = text(settings, element.dataset.i18n);
    for (const [data, attr] of [['i18nTitle', 'title'], ['i18nPlaceholder', 'placeholder'], ['i18nAria', 'aria-label']]) {
      const selector = data.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
      for (const element of root.querySelectorAll(`[data-${selector}]`)) element.setAttribute(attr, text(settings, element.dataset[data]));
    }
  }
  function openDialog({ title, detail, signal, fallback, setup }) {
    if (signal?.aborted) return Promise.resolve(fallback);
    return new Promise(resolve => {
      let previous = document.activeElement;
      while (previous?.shadowRoot?.activeElement) previous = previous.shadowRoot.activeElement;
      const host = document.createElement('div');
      const shadow = host.attachShadow({ mode: 'open' });
      const isolate = document.createElement('style'); isolate.textContent = ':host{all:initial;color-scheme:dark;}';
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = chrome.runtime.getURL('theme.css');
      const dialog = document.createElement('dialog'); dialog.className = 'sn-dialog';
      const heading = document.createElement('h2'); heading.id = 'sn-dialog-title'; heading.textContent = title;
      dialog.setAttribute('aria-labelledby', heading.id); dialog.append(heading);
      if (detail) {
        const description = document.createElement('p'); description.id = 'sn-dialog-detail'; description.textContent = detail;
        dialog.setAttribute('aria-describedby', description.id); dialog.append(description);
      }
      let settled = false;
      const finish = value => { if (settled) return; settled = true; signal?.removeEventListener('abort', abort); if (dialog.open) dialog.close(); host.remove(); if (previous?.isConnected) previous.focus?.(); resolve(value); };
      const abort = () => finish(fallback);
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(fallback); });
      const focusTarget = setup(dialog, finish);
      shadow.append(isolate, link, dialog); document.documentElement.append(host);
      dialog.showModal(); focusTarget?.focus();
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
  function confirm({ title, detail, accept, settings, signal }) {
    return openDialog({
      title, detail, signal, fallback: false,
      setup(dialog, finish) {
        const actions = document.createElement('div'); actions.className = 'sn-dialog-actions';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = text(settings, 'cancel'); cancel.autofocus = true;
        const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'danger'; yes.textContent = accept;
        cancel.addEventListener('click', () => finish(false)); yes.addEventListener('click', () => finish(true));
        actions.append(cancel, yes); dialog.append(actions);
        return cancel;
      }
    });
  }
  function prompt({ title, detail, value = '', placeholder = '', maxLength, multiline = false, accept, settings, signal }) {
    return openDialog({
      title, detail, signal, fallback: null,
      setup(dialog, finish) {
        const field = document.createElement(multiline ? 'textarea' : 'input');
        field.className = 'sn-dialog-input';
        if (!multiline) field.type = 'text'; else field.rows = 4;
        field.value = String(value ?? '');
        if (placeholder) field.placeholder = placeholder;
        if (Number.isInteger(maxLength) && maxLength > 0) field.maxLength = maxLength;
        field.setAttribute('aria-labelledby', 'sn-dialog-title');
        dialog.append(field);
        if (Number.isInteger(maxLength) && maxLength > 0) {
          const counter = document.createElement('p'); counter.className = 'hint sn-dialog-counter';
          const syncCounter = () => { counter.textContent = `${[...field.value].length} / ${maxLength}`; };
          syncCounter(); field.addEventListener('input', syncCounter); dialog.append(counter);
        }
        field.addEventListener('keydown', event => {
          if (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)) { event.preventDefault(); finish(field.value); }
        });
        const actions = document.createElement('div'); actions.className = 'sn-dialog-actions';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = text(settings, 'cancel');
        const save = document.createElement('button'); save.type = 'button'; save.className = 'primary'; save.textContent = accept || text(settings, 'save');
        cancel.addEventListener('click', () => finish(null)); save.addEventListener('click', () => finish(field.value));
        actions.append(cancel, save); dialog.append(actions);
        return field;
      }
    });
  }
  async function diagnostics() {
    const { actLog = [], syrinSyncStatus } = await chrome.storage.local.get({ actLog: [], syrinSyncStatus: null });
    const events = actLog.slice(-50).map(SyrinNext.diagnosticEvent).filter(Boolean).map(event => ({ at: new Date(event.t).toISOString(), ...(event.code ? { code: event.code, platform: event.platform, state: event.state } : { kind: event.k, platform: event.site }) }));
    const sync = ['synced', 'local-only', 'pending', 'capacity', 'upgrade-required'].includes(syrinSyncStatus?.state) ? syrinSyncStatus.state : 'unknown';
    return JSON.stringify({ product: 'Syrin Next', format: 2, version: chrome.runtime.getManifest().version, generatedAt: new Date().toISOString(), sync, events, redacted: ['URLs', 'authors', 'titles', 'account identifiers', 'message details'] }, null, 2);
  }
  function link(raw, label) {
    const url = SyrinNext.cleanPage(raw);
    const element = document.createElement(url ? 'a' : 'span'); element.className = 'title'; element.textContent = label;
    if (url) { element.href = url; element.target = '_blank'; element.rel = 'noopener noreferrer'; }
    return element;
  }
  function setText(element, value) {
    if (element && element.textContent !== String(value)) element.textContent = String(value);
  }
  function revealSection(id) {
    const target = document.getElementById(id);
    if (!target) return;
    for (let element = target; element; element = element.parentElement) if (element instanceof HTMLDetailsElement) element.open = true;
    target.scrollIntoView();
  }
  globalThis.SyrinUI = Object.freeze({ text, translate, confirm, prompt, diagnostics, link, setText, revealSection });
})();
