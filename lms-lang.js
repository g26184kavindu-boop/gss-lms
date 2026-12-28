(function () {
  'use strict';

  var STORAGE_KEY = 'gss_lms_lang';
  var DEFAULT_LANG = 'en';

  var EN_TO_SI = {
    // Navigation & Roles
    'Head Portal': 'ප්‍රධානී පුවරුව',
    'Trainer Dashboard': 'පුහුණුකරු පුවරුව',
    'QAT Dashboard': 'QAT පුවරුව',
    'Dashboard': 'උපකරණ පුවරුව',
    'Trainer Register': 'පුහුණුකරු ලියාපදිංචිය',
    'Trainer Details': 'පුහුණුකරු විස්තර',
    'QAT Register': 'QAT ලියාපදිංචිය',
    'QAT Details': 'QAT විස්තර',
    'Add Course': 'පාඨමාලාව එක් කරන්න',
    'Courses': 'පාඨමාලා',
    'Data Management': 'දත්ත කළමනාකරණය',
    'Profile': 'පැතිකඩ',
    'Settings': 'සැකසුම්',
    'Logout': 'ඉවත් වන්න',
    'Welcome back,': 'නැවත සාදරයෙන් පිළිගනිමු,',
    'Welcome back': 'නැවත සාදරයෙන් පිළිගනිමු',
    'General Admin': 'ප්‍රධාන පරිපාලක',
    'Department Head': 'දෙපාර්තමේන්තු ප්‍රධානී',
    'General Admin Only': 'General Admin සඳහා පමණි',
    'Department Heads': 'දෙපාර්තමේන්තු ප්‍රධානීන්',
    'Trainers': 'පුහුණුකරුවන්',

    // Dashboards & KPI cards
    'General Admin Dashboard': 'ප්‍රධාන පරිපාලක පුවරුව',
    'Department Head Dashboard': 'දෙපාර්තමේන්තු ප්‍රධානී පුවරුව',
    'Department Courses': 'දෙපාර්තමේන්තු පාඨමාලා',
    'Department Trainers': 'දෙපාර්තමේන්තු පුහුණුකරුවන්',
    'Enrolled QATs': 'ලියාපදිංචි QATs',
    'Completed Courses': 'සම්පූර්ණ කළ පාඨමාලා',
    'My Courses': 'මගේ පාඨමාලා',
    'My QATs Performance': 'මගේ QAT වරුන්ගේ ප්‍රගතිය',
    'View Courses': 'පාඨමාලා බලන්න',
    'View Trainers': 'පුහුණුකරුවන් බලන්න',
    'View QATs': 'QATs බලන්න',
    'View All': 'සියල්ල බලන්න',
    'Handover Role': 'තනතුර පවරන්න',
    'Change Password': 'මුරපදය වෙනස් කරන්න',
    'Department Trainer Accounts': 'දෙපාර්තමේන්තු පුහුණුකරු ගිණුම්',
    'Department QAT Accounts': 'දෙපාර්තමේන්තු QAT ගිණුම්',
    'Online Now': 'දැනට Online සිටින අය',
    'Online Audio / Video Calls': 'Online Audio / Video ඇමතුම්',
    'Trainers Online': 'Online පුහුණුකරුවන්',
    'QATs Online': 'Online QATs',
    'Just now': 'දැන්ම',
    'Realtime: Shows logins and removes logouts in real time': 'සජීවී: login වූ ගමන් පෙනේ, logout වූ ගමන් අයින් වේ',
    'No active members online': 'දැනට කිසිවෙකු online නොමැත',
    'No active members online right now.': 'දැනට කිසිවෙකු online නොමැත.',
    'No users are currently online.': 'දැනට Online සිටින පරිශීලකයින් කිසිවෙකු නොමැත.',
    'Course Retake Audit Log': 'Course Retake විශේෂ අවසර වාර්තාව',
    'Live record of all Course Retake approvals granted by Department Heads and Trainers for QATs.': 'Department Heads සහ Trainers විසින් QAT ලාට Course Retake කිරීමට ලබා දුන් සියලු අවසරයන්ගේ සජීවී වාර්තාව.',
    'Confirm': 'තහවුරු කරන්න',
    'Reject': 'ප්‍රතික්ෂේප කරන්න',
    'Approve': 'අනුමත කරන්න',
    'Decline': 'ප්‍රතික්ෂේප කරන්න',
    'Cancel': 'අවලංගු කරන්න',
    'Save': 'සුරකින්න',
    'Save Changes': 'වෙනස්කම් සුරකින්න',
    'Close': 'වසන්න',
    'Delete': 'මකන්න',
    'Edit': 'සංස්කරණය',
    'View': 'බලන්න',
    'Search': 'සොයන්න',
    'Actions': 'ක්‍රියා',
    'Status': 'තත්ත්වය',
    'Active': 'සක්‍රීය',
    'Pending': 'අනුමැතිය බලාපොරොත්තුවෙන්',
    'Passed': 'සමත්',
    'Failed': 'අසමත්',
    'Completed': 'සම්පූර්ණයි',
    'Online Since': 'Online සිටින වේලාව',
    'Call': 'ඇමතුම',
    'Calls': 'ඇමතුම්',
    'Department': 'දෙපාර්තමේන්තුව',
    'Name': 'නම',
    'Full Name': 'සම්පූර්ණ නම',
    'Role': 'තනතුර',
    'Score': 'ලකුණු',
    'Course': 'පාඨමාලාව',
    'Date / Time': 'දිනය / වේලාව',
    'Granted By (Head / Trainer)': 'අවසර දුන්නේ (ප්‍රධානී / පුහුණුකරු)',
    'QAT G ID & Name': 'QAT G ID සහ නම',

    // Courses, Add Course & Learning Flow
    'The video pauses at the configured timestamp and asks questions.': 'Pause timestamp එකේදී video එක නතර වී ප්‍රශ්න අසයි.',
    'You can attach images relevant to the question.': 'ප්‍රශ්නයට අදාළව පින්තූර (Images) එක් කළ හැක.',
    'Course Completed / Attempted': 'පාඨමාලාව දැනටමත් අවසන් කර ඇත',
    '📖 Review Video / PDF (No Quiz)': '📖 Video / PDF නැවත බලන්න (Quiz නොමැතිව)',
    '📖 Review Mode: Since you have passed this course, you can freely review the Video and PDF (no video quizzes or final quiz).': '📖 Review Mode: ඔබ මෙම පාඨමාලාව සමත් වී ඇති බැවින් නැවත මතක් කර ගැනීම සඳහා Video සහ PDF නිදහසේ නැරඹිය හැක (Video Quizzes හෝ Final Quiz නොපැමිණේ).',
    '⚠️ Retake Mode Active: Your Trainer or Department Head has granted special permission to retake this course.': '⚠️ Retake Mode සක්‍රීයයි: ඔබගේ Trainer හෝ Department Head විසින් මෙම පාඨමාලාව නැවත හැදෑරීමට විශේෂ අවසරයක් ලබා දී ඇත.',
    'Preview Mode: Admin / Super Admin scores are not recorded.': 'Preview Mode: Admin / Super Admin ගේ ලකුණු සටහන් නොවේ.',
    'The "Next" button unlocks once you finish watching the entire video. Forward skipping is disabled.': 'වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් වූ පසු "Next" බොත්තම සක්‍රිය වේ. Forward Skip කිරීම තහනම්ය.',
    'Watching video (Forward skipping is disabled)...': 'වීඩියෝව නරඹන්න (Forward Skip කිරීම තහනම් කර ඇත)...',
    '▶ Press Play to watch the video (Forward skipping is disabled)...': '▶ වීඩියෝව නැරඹීමට Play බොත්තම ඔබන්න (Forward Skip කිරීම තහනම්ය)...',
    '✓ Video complete! Click "Next" to continue.': '✓ වීඩියෝව සම්පූර්ණයි! "Next" ඔබා ඉදිරියට යන්න.',
    'No video attached.': 'වීඩියෝවක් අමුණා නැත.',
    'Read the document (PDF) for this course:': 'මෙම පාඨමාලාවට අදාළ ලේඛනය (PDF) කියවන්න:',
    'No PDF document attached.': 'PDF ලේඛනයක් අමුණා නැත.',
    'Answer all questions and submit within the time limit.': 'සියලු ප්‍රශ්න වලට පිළිතුරු සපයා නියමිත කාලය තුළ Submit කරන්න.',
    'This course has no quiz questions.': 'මෙම පාඨමාලාවට Quiz ප්‍රශ්න නැත.',
    'You did not pass (Failed)': 'ඔබ සමත් වූයේ නැත (Failed)',
    'Result recorded successfully in the system.': 'ප්‍රතිඵලය සාර්ථකව පද්ධතියේ සටහන් විය.',
    'Please ask your Trainer or Department Head for permission to retake this course.': 'මෙම පාඨමාලාව නැවත හැදෑරීම සඳහා ඔබගේ Trainer හෝ Department Head ගේ අවසරය ලබාගන්න.',
    'Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.': 'වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.',
    '⚠️ Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.': '⚠️ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.',
    '⚠ Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.': '⚠ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.',
    'Opening in a new tab is disabled': 'නව Tab එකකින් විවෘත කිරීම තහනම්ය',
    '⚠️ Opening in a new tab is disabled.': '⚠️ නව Tab එකකින් විවෘත කිරීම තහනම්ය.',
    'Skipping is disabled': 'Skip කිරීම තහනම්ය',
    'Forward skipping is disabled': 'Forward Skip කිරීම තහනම්ය',
    'Speed / Settings locked': 'Speed / Settings අවහිර කර ඇත',
    '⚠️ Changing playback speed is disabled.': '⚠️ Playback Speed වෙනස් කිරීම තහනම්ය.',
    '⚠️ Changing playback speed is disabled. Use the Zoom button at the top right for fullscreen.': '⚠️ Playback Speed වෙනස් කිරීම තහනම්ය. Fullscreen සඳහා ඉහළ දකුණු කෙළවරේ Zoom බොත්තම භාවිතා කරන්න.',
    'You must finish watching the full video.': 'වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් කළ යුතුය.',
    'Please select an answer.': 'කරුණාකර පිළිතුරක් තෝරන්න.',
    '⏳ Time is up! Your selected answers are being submitted automatically.': '⏳ කාල සීමාව අවසන් විය! ඔබ තෝරාගත් පිළිතුරු ස්වයංක්‍රීයව Submit වේ.',
    '✓ Correct! Video complete.': '✓ නිවැරදියි! වීඩියෝව සම්පූර්ණයි.',
    '✓ Correct! Continuing the video.': '✓ නිවැරදියි! වීඩියෝව ඉදිරියට ධාවනය වේ.',
    '✗ Incorrect! Please watch the video carefully from the beginning.': '✗ වැරදියි! වීඩියෝව නැවත මුල සිට අවධානයෙන් නරඹන්න.',
    '✗ Incorrect! Please rewatch carefully from after Checkpoint 1.': '✗ වැරදියි! 1 වෙනි Checkpoint එකෙන් පසු කොටස නැවත අවධානයෙන් නරඹන්න.',
    'Access denied: You can only view courses created by you.': 'අවසර නැත: ඔබට නැරඹිය හැක්කේ ඔබ විසින් නිර්මාණය කළ පාඨමාලා පමණි.'
  };

  var MIXED_TO_EN = {
    // Screenshots & Dashboard mixed strings
    'Realtime: login වූ ගමන් පෙනේ, logout වූ ගමන් අයින් වේ': 'Realtime: Shows logins and removes logouts in real time',
    'සජීවී: login වූ ගමන් පෙනේ, logout වූ ගමන් අයින් වේ': 'Realtime: Shows logins and removes logouts in real time',
    'දැන් කිසිවෙකු online නෑ (No active members online)': 'No active members online',
    'Course Retake Audit Log (විශේෂ අවසර වාර්තාව)': 'Course Retake Audit Log',
    'Department Heads සහ Trainers විසින් QAT ලාට Course Retake කිරීමට ලබා දුන් සියලු අවසරයන්ගේ සජීවී වාර්තාව.': 'Live record of all Course Retake approvals granted by Department Heads and Trainers for QATs.',
    'දැනට Online සිටින පරිශීලකයින් කිසිවෙකු නොමැත.': 'No users are currently online.',
    'Pause timestamp එකේදී video එක නතර වී ප්‍රශ්න අසයි.': 'The video pauses at the configured timestamp and asks questions.',
    'ප්‍රශ්නයට අදාළව පින්තූර (Images) එක් කළ හැක.': 'You can attach images relevant to the question.',

    // Course Learning Flow HTML strings
    'පාඨමාලාව දැනටමත් අවසන් කර ඇත (Course Completed / Attempted)': 'Course Completed / Attempted',
    '📖 Review Video / PDF (Quiz නොමැතිව නරඹන්න)': '📖 Review Video / PDF (No Quiz)',
    '📖 Review Mode: ඔබ මෙම පාඨමාලාව සමත් වී ඇති බැවින් නැවත මතක් කර ගැනීම සඳහා Video සහ PDF නිදහසේ නැරඹිය හැක (Video Quizzes හෝ Final Quiz නොපැමිණේ).': '📖 Review Mode: Since you have passed this course, you can freely review the Video and PDF (no video quizzes or final quiz).',
    '⚠️ Retake Mode Active: ඔබගේ Trainer හෝ Department Head විසින් මෙම පාඨමාලාව නැවත හැදෑරීමට විශේෂ අවසරයක් ලබා දී ඇත.': '⚠️ Retake Mode Active: Your Trainer or Department Head has granted special permission to retake this course.',
    'Retake Mode Active: ඔබගේ Trainer හෝ Department Head විසින් මෙම පාඨමාලාව නැවත හැදෑරීමට විශේෂ අවසරයක් ලබා දී ඇත.': 'Retake Mode Active: Your Trainer or Department Head has granted special permission to retake this course.',
    'Preview Mode: Admin / Super Admin ගේ ලකුණු සටහන් නොවේ.': 'Preview Mode: Admin / Super Admin scores are not recorded.',
    'වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් වූ පසු "Next" බොත්තම සක්‍රිය වේ. Forward Skip කිරීම තහනම්ය.': 'The "Next" button unlocks once you finish watching the entire video. Forward skipping is disabled.',
    'වීඩියෝව නරඹන්න (Forward Skip කිරීම තහනම් කර ඇත)...': 'Watching video (Forward skipping is disabled)...',
    '▶ වීඩියෝව නැරඹීමට Play බොත්තම ඔබන්න (Forward Skip කිරීම තහනම්ය)...': '▶ Press Play to watch the video (Forward skipping is disabled)...',
    '⚠ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.': '⚠ Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.',
    '⚠️ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.': '⚠️ Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.',
    'වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.': 'Skipping the video is disabled! Keyboard arrow keys and seekbar are locked.',
    '✓ වීඩියෝව සම්පූර්ණයි! "Next" ඔබා ඉදිරියට යන්න.': '✓ Video complete! Click "Next" to continue.',
    'වීඩියෝවක් අමුණා නැත.': 'No video attached.',
    'මෙම පාඨමාලාවට අදාළ ලේඛනය (PDF) කියවන්න:': 'Read the document (PDF) for this course:',
    'PDF ලේඛනයක් අමුණා නැත.': 'No PDF document attached.',
    'සියලු ප්‍රශ්න වලට පිළිතුරු සපයා නියමිත කාලය තුළ Submit කරන්න.': 'Answer all questions and submit within the time limit.',
    'මෙම පාඨමාලාවට Quiz ප්‍රශ්න නැත.': 'This course has no quiz questions.',
    'ඔබ සමත් වූයේ නැත (Failed)': 'You did not pass (Failed)',
    'ප්‍රතිඵලය සාර්ථකව පද්ධතියේ සටහන් විය.': 'Result recorded successfully in the system.',
    'මෙම පාඨමාලාව නැවත හැදෑරීම සඳහා ඔබගේ Trainer හෝ Department Head ගේ අවසරය ලබාගන්න.': 'Please ask your Trainer or Department Head for permission to retake this course.',
    'නව Tab එකකින් විවෘත කිරීම තහනම්ය': 'Opening in a new tab is disabled',
    '⚠️ නව Tab එකකින් විවෘත කිරීම තහනම්ය.': '⚠️ Opening in a new tab is disabled.',
    'Skip කිරීම තහනම්ය': 'Skipping is disabled',
    'Forward Skip කිරීම තහනම්ය': 'Forward skipping is disabled',
    'Speed / Settings අවහිර කර ඇත': 'Speed / Settings locked',
    '⚠️ Playback Speed වෙනස් කිරීම තහනම්ය.': '⚠️ Changing playback speed is disabled.',
    '⚠️ Playback Speed වෙනස් කිරීම තහනම්ය. Fullscreen සඳහා ඉහළ දකුණු කෙළවරේ Zoom බොත්තම භාවිතා කරන්න.': '⚠️ Changing playback speed is disabled. Use the Zoom button at the top right for fullscreen.',
    'වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් කළ යුතුය.': 'You must finish watching the full video.',
    'කරුණාකර පිළිතුරක් තෝරන්න.': 'Please select an answer.',
    '⏳ කාල සීමාව අවසන් විය! ඔබ තෝරාගත් පිළිතුරු ස්වයංක්‍රීයව Submit වේ.': '⏳ Time is up! Your selected answers are being submitted automatically.',
    '✓ නිවැරදියි! වීඩියෝව සම්පූර්ණයි.': '✓ Correct! Video complete.',
    '✓ නිවැරදියි! වීඩියෝව ඉදිරියට ධාවනය වේ.': '✓ Correct! Continuing the video.',
    '✗ වැරදියි! වීඩියෝව නැවත මුල සිට අවධානයෙන් නරඹන්න.': '✗ Incorrect! Please watch the video carefully from the beginning.',
    '✗ වැරදියි! 1 වෙනි Checkpoint එකෙන් පසු කොටස නැවත අවධානයෙන් නරඹන්න.': '✗ Incorrect! Please rewatch carefully from after Checkpoint 1.',
    'අවසර නැත: ඔබට නැරඹිය හැක්කේ ඔබ විසින් නිර්මාණය කළ පාඨමාලා පමණි.': 'Access denied: You can only view courses created by you.',
    'සාර්ථකව සමත් වී ඇත (Passed)': 'Passed successfully',
    'අසමත් වී ඇත (Failed)': 'Failed'
  };

  // Fallback fragment replacements for split inline text nodes inside <b>...</b>
  var MIXED_NODE_FRAGMENTS = [
    ['▶ වීඩියෝව නැරඹීමට', '▶ Press'],
    ['බොත්තම ඔබන්න (', 'to watch the video ('],
    ['බොත්තම ඔබන්න', 'to watch the video'],
    ['කිරීම තහනම්ය)...', 'is disabled)...'],
    ['කිරීම තහනම් කර ඇත)...', 'is disabled)...'],
    ['වීඩියෝව නරඹන්න (', 'Watching video ('],
    ['⚠ වීඩියෝව', '⚠ Video'],
    ['⚠️ වීඩියෝව', '⚠️ Video'],
    ['කිරීම තහනම්!', 'is disabled!'],
    ['අවහිර කර ඇත.', 'are locked.']
  ];

  // Build reverse SI -> EN map automatically
  var SI_TO_EN = {};
  Object.keys(EN_TO_SI).forEach(function (en) {
    var si = EN_TO_SI[en];
    if (!SI_TO_EN[si]) SI_TO_EN[si] = en;
  });
  Object.keys(MIXED_TO_EN).forEach(function (mixed) {
    SI_TO_EN[mixed] = MIXED_TO_EN[mixed];
  });

  var SI_PATTERNS = [
    [/^(\d+) min ago$/, function (m) { return 'විනාඩි ' + m + ' කට පෙර'; }],
    [/^Scope: All Departments \(General Admin\)$/, function () { return 'විෂය පථය: සියලුම දෙපාර්තමේන්තු (General Admin)'; }],
    [/^Scope: (.+) Department$/, function (d) { return 'විෂය පථය: ' + d + ' දෙපාර්තමේන්තුව'; }],
    [/^You have (\d+) unanswered question\(s\)\. Do you want to submit your quiz\?$/, function (n) { return 'පිළිතුරු නොදුන් ප්‍රශ්න ' + n + 'ක් ඇත. ඔබගේ Quiz එක Submit කිරීමට අවශ්‍යද?'; }],
    [/^Access denied: This course does not belong to the (.+) Department\.$/, function (d) { return 'අවසර නැත: මෙම පාඨමාලාව ' + d + ' Department එකට අයත් නොවේ.'; }]
  ];

  var MIXED_TO_EN_PATTERNS = [
    [/^පිළිතුරු නොදුන් ප්‍රශ්න (\d+)ක් ඇත\. ඔබගේ Quiz එක Submit කිරීමට අවශ්‍යද\?$/, function (n) { return 'You have ' + n + ' unanswered question(s). Do you want to submit your quiz?'; }],
    [/^අවසර නැත: මෙම පාඨමාලාව (.+) Department එකට අයත් නොවේ\.$/, function (d) { return 'Access denied: This course does not belong to the ' + d + ' Department.'; }],
    [/^ඔබ (.+) දින ලකුණු ([\d.]+ \/ [\d.]+) ක් ලබාගනිමින් මෙම පාඨමාලාවෙන් (.+)\. නැවත හැදෑරීම සඳහා ඔබගේ Trainer හෝ Department Head ගේ අවසරය ලබාගන්න\.$/, function (date, score, status) {
      var enStatus = status.indexOf('Passed') !== -1 ? 'passed' : 'failed';
      return 'On ' + date + ', you scored ' + score + ' and ' + enStatus + ' this course. Please ask your Trainer or Department Head for permission to retake it.';
    }]
  ];

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  // STRICT allowlist so structural containers like <div id="step-video"> are NEVER wiped out!
  var SAFE_INLINE_PARENTS = { SPAN: 1, P: 1, H1: 1, H2: 1, H3: 1, H4: 1 };
  var SAFE_INLINE_CHILDREN = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label'];
  var origTextMap = new WeakMap();
  var origAttrMap = new WeakMap();
  var origInlineHtmlMap = new WeakMap();

  function getLang() {
    try {
      var v = localStorage.getItem(STORAGE_KEY);
      return v === 'si' ? 'si' : DEFAULT_LANG;
    } catch (e) {
      return DEFAULT_LANG;
    }
  }

  function setLang(lang) {
    var next = lang === 'si' ? 'si' : 'en';
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
    applyLanguage(next);
  }

  function isSkipped(node) {
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    while (el) {
      if (SKIP_TAGS[el.tagName]) return true;
      if (el.id === 'language' || (el.hasAttribute && el.hasAttribute('data-no-translate'))) return true;
      el = el.parentElement;
    }
    return false;
  }

  function translateString(raw, lang) {
    if (!raw) return raw;
    var lead = (raw.match(/^\s*/) || [''])[0];
    var trail = (raw.match(/\s*$/) || [''])[0];
    var core = raw.trim();
    if (!core) return raw;

    if (lang === 'si') {
      if (EN_TO_SI[core]) return lead + EN_TO_SI[core] + trail;
      for (var i = 0; i < SI_PATTERNS.length; i++) {
        var m = core.match(SI_PATTERNS[i][0]);
        if (m) return lead + SI_PATTERNS[i][1].apply(null, m.slice(1)) + trail;
      }
      return raw;
    }

    // English mode: reverse any Sinhala / mixed text cleanly
    if (SI_TO_EN[core]) return lead + SI_TO_EN[core] + trail;
    for (var j = 0; j < MIXED_TO_EN_PATTERNS.length; j++) {
      var mm = core.match(MIXED_TO_EN_PATTERNS[j][0]);
      if (mm) return lead + MIXED_TO_EN_PATTERNS[j][1].apply(null, mm.slice(1)) + trail;
    }
    return raw;
  }

  function translateFragmentsToEn(raw) {
    if (!raw || !/[\u0D80-\u0DFF]/.test(raw)) return raw;
    var out = raw;
    for (var i = 0; i < MIXED_NODE_FRAGMENTS.length; i++) {
      var pair = MIXED_NODE_FRAGMENTS[i];
      if (out.indexOf(pair[0]) !== -1) {
        out = out.split(pair[0]).join(pair[1]);
      }
    }
    return out;
  }

  function tryInlineContainer(el, lang) {
    if (!el || !SAFE_INLINE_PARENTS[el.tagName]) return false;
    if (!el.children || el.children.length === 0) return false;
    if (isSkipped(el)) return false;

    // Only allow pure text + simple inline formatting tags (b/strong/i/em/u) with NO id and NO nested children
    for (var i = 0; i < el.children.length; i++) {
      var ch = el.children[i];
      if (!SAFE_INLINE_CHILDREN[ch.tagName]) return false;
      if (ch.id) return false;
      if (ch.children && ch.children.length > 0) return false;
    }

    if (lang === 'en') {
      var txt = (el.textContent || '').trim();
      if (!txt) return false;
      var enMatch = SI_TO_EN[txt];
      if (!enMatch) {
        for (var j = 0; j < MIXED_TO_EN_PATTERNS.length; j++) {
          var m = txt.match(MIXED_TO_EN_PATTERNS[j][0]);
          if (m) {
            enMatch = MIXED_TO_EN_PATTERNS[j][1].apply(null, m.slice(1));
            break;
          }
        }
      }
      if (enMatch && el.textContent !== enMatch) {
        if (!origInlineHtmlMap.has(el)) origInlineHtmlMap.set(el, el.innerHTML);
        el.textContent = enMatch;
        return true;
      }
    } else if (origInlineHtmlMap.has(el)) {
      var saved = origInlineHtmlMap.get(el);
      if (el.innerHTML !== saved) {
        el.innerHTML = saved;
        return true;
      }
    }
    return false;
  }

  function translateTextNode(node, lang) {
    if (isSkipped(node)) return;
    var val = node.nodeValue || '';
    if (!val.trim()) return;

    if (!origTextMap.has(node)) {
      origTextMap.set(node, val);
    }
    var base = origTextMap.get(node);
    var next;
    if (lang === 'si') {
      next = translateString(base, 'si');
    } else {
      next = translateString(base, 'en');
      if (next === base) next = translateFragmentsToEn(base);
    }
    if (node.nodeValue !== next) {
      node.nodeValue = next;
    }
  }

  function translateAttrs(el, lang) {
    if (!el || !el.getAttribute || isSkipped(el)) return;
    var cache = origAttrMap.get(el);
    if (!cache) {
      cache = {};
      origAttrMap.set(el, cache);
    }
    for (var i = 0; i < ATTRS.length; i++) {
      var attr = ATTRS[i];
      var cur = el.getAttribute(attr);
      if (cur == null) continue;
      if (!(attr in cache)) cache[attr] = cur;
      var next = translateString(cache[attr], lang);
      if (cur !== next) el.setAttribute(attr, next);
    }
  }

  function walk(root, lang) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateTextNode(root, lang);
      return;
    }
    if (root.nodeType !== 1) return;
    if (isSkipped(root)) return;

    translateAttrs(root, lang);
    if (tryInlineContainer(root, lang)) return;

    var child = root.firstChild;
    while (child) {
      var nextSibling = child.nextSibling;
      walk(child, lang);
      child = nextSibling;
    }
  }

  var applying = false;
  function applyLanguage(lang) {
    if (applying) return;
    applying = true;
    try {
      document.documentElement.lang = lang === 'si' ? 'si' : 'en';
      if (document.body) walk(document.body, lang);
      // Update sidebar toggle label if present
      var langBtn = document.getElementById('language');
      if (langBtn) {
        var span = langBtn.querySelector('span') || langBtn;
        span.textContent = lang === 'si' ? 'English' : 'සිංහල';
      }
    } finally {
      applying = false;
    }
  }

  // Wrap alert / confirm safely so popup messages also follow the selected language
  var origAlert = window.alert ? window.alert.bind(window) : null;
  var origConfirm = window.confirm ? window.confirm.bind(window) : null;
  if (origAlert) {
    window.alert = function (msg) {
      var text = typeof msg === 'string' ? translateString(msg, getLang()) : msg;
      return origAlert(text);
    };
  }
  if (origConfirm) {
    window.confirm = function (msg) {
      var text = typeof msg === 'string' ? translateString(msg, getLang()) : msg;
      return origConfirm(text);
    };
  }

  // Ensure dynamic title tooltips translate on hover too
  document.addEventListener('pointerenter', function (e) {
    if (e.target && e.target.nodeType === 1 && e.target.hasAttribute && e.target.hasAttribute('title')) {
      translateAttrs(e.target, getLang());
    }
  }, true);

  function init() {
    applyLanguage(getLang());

    var langBtn = document.getElementById('language');
    if (langBtn) {
      langBtn.addEventListener('click', function (e) {
        e.preventDefault();
        setLang(getLang() === 'si' ? 'en' : 'si');
      });
    }

    var observer = new MutationObserver(function (mutations) {
      if (applying) return;
      var lang = getLang();
      applying = true;
      try {
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          if (m.type === 'characterData' && m.target) {
            if (!isSkipped(m.target)) {
              origTextMap.set(m.target, m.target.nodeValue || '');
              translateTextNode(m.target, lang);
            }
          } else if (m.type === 'childList') {
            for (var j = 0; j < m.addedNodes.length; j++) {
              walk(m.addedNodes[j], lang);
            }
          } else if (m.type === 'attributes' && m.target) {
            var attr = m.attributeName;
            if (ATTRS.indexOf(attr) !== -1 && !isSkipped(m.target)) {
              var cache = origAttrMap.get(m.target) || {};
              cache[attr] = m.target.getAttribute(attr);
              origAttrMap.set(m.target, cache);
              translateAttrs(m.target, lang);
            }
          }
        }
      } finally {
        applying = false;
      }
    });

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  window.GSS_LANG = {
    get: getLang,
    set: setLang,
    apply: function () { applyLanguage(getLang()); },
    translate: function (text) { return translateString(text, getLang()); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
