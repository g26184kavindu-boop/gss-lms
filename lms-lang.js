/* GSS LMS Auto Translator (lms-lang.js v2)
 * Default: 100% Pure English (auto-cleans mixed Sinhala text & tooltips on HTML pages)
 * Toggle: Click "සිංහල" in sidebar -> Sinhala | Click "English" -> Pure English
 * Replace lms-lang.js in GitHub and update script tag to: <script src="lms-lang.js?v=2"></script>
 */
(function () {
  if (window.__GSS_LMS_LANG_V2__) return;
  window.__GSS_LMS_LANG_V2__ = true;
  window.__GSS_LMS_LANG_INIT__ = true;

  var STORAGE_KEY = "lms_lang";
  var TRANSLATED_ATTRS = ["placeholder", "title", "aria-label"];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, SVG: 1, PATH: 1 };
  var INLINE_BLOCK_TAGS = { SPAN: 1, P: 1, DIV: 1, H1: 1, H2: 1, H3: 1, H4: 1, LABEL: 1, TD: 1, TH: 1, LI: 1 };
  var TOGGLE_SELECTOR = 'a[href="#language"], [data-lang-toggle], #lang-toggle, #language-toggle, #language';
  var SINHALA_RE = /[\u0D80-\u0DFF]/;

  function norm(s) { return String(s || "").replace(/\s+/g, " ").trim(); }

  var EN_TO_SI = {
    // Navigation & Roles
    "Head Portal": "ප්‍රධානී පුවරුව",
    "Trainer Dashboard": "පුහුණුකරු පුවරුව",
    "QAT Dashboard": "QAT පුවරුව",
    "Dashboard": "උපකරණ පුවරුව",
    "Trainer Register": "පුහුණුකරු ලියාපදිංචිය",
    "Trainer Details": "පුහුණුකරු විස්තර",
    "QAT Register": "QAT ලියාපදිංචිය",
    "QAT Details": "QAT විස්තර",
    "Add Course": "පාඨමාලාව එක් කරන්න",
    "Courses": "පාඨමාලා",
    "Data Management": "දත්ත කළමනාකරණය",
    "Profile": "පැතිකඩ",
    "Settings": "සැකසුම්",
    "Logout": "ඉවත් වන්න",
    "Welcome back,": "නැවත සාදරයෙන් පිළිගනිමු,",
    "Welcome back": "නැවත සාදරයෙන් පිළිගනිමු",
    "General Admin": "ප්‍රධාන පරිපාලක",
    "Department Head": "දෙපාර්තමේන්තු ප්‍රධානී",
    "General Admin Only": "General Admin සඳහා පමණි",
    "Department Heads": "දෙපාර්තමේන්තු ප්‍රධානීන්",
    "Trainers": "පුහුණුකරුවන්",

    // Dashboards & KPIs
    "General Admin Dashboard": "ප්‍රධාන පරිපාලක පුවරුව",
    "Department Head Dashboard": "දෙපාර්තමේන්තු ප්‍රධානී පුවරුව",
    "Department Courses": "දෙපාර්තමේන්තු පාඨමාලා",
    "Department Trainers": "දෙපාර්තමේන්තු පුහුණුකරුවන්",
    "Enrolled QATs": "ලියාපදිංචි QATs",
    "Completed Courses": "සම්පූර්ණ කළ පාඨමාලා",
    "My Courses": "මගේ පාඨමාලා",
    "My Courses Status": "මගේ පාඨමාලා තත්ත්වය",
    "My Created Courses": "මම සෑදූ පාඨමාලා",
    "My Enrolled QATs": "මගේ QATs",
    "Total Completions": "මුළු සම්පූර්ණ කිරීම්",
    "Average Quiz Score": "සාමාන්‍ය Quiz ලකුණු",
    "My QATs Performance": "මගේ QAT වරුන්ගේ ප්‍රගතිය",
    "My QATs Performance & Retake Management": "මගේ QAT වරුන්ගේ ප්‍රගතිය සහ Retake කළමනාකරණය",
    "View Courses": "පාඨමාලා බලන්න",
    "View Trainers": "පුහුණුකරුවන් බලන්න",
    "View QATs": "QATs බලන්න",
    "View All": "සියල්ල බලන්න",
    "Handover Role": "තනතුර පවරන්න",
    "Change Password": "මුරපදය වෙනස් කරන්න",
    "Department Trainer Accounts": "දෙපාර්තමේන්තු පුහුණුකරු ගිණුම්",
    "Department QAT Accounts": "දෙපාර්තමේන්තු QAT ගිණුම්",
    "Online Now": "දැනට Online සිටින අය",
    "Online Now — Audio & Video Call": "දැනට Online — Audio සහ Video ඇමතුම්",
    "Online Heads & General Admin": "Online ප්‍රධානීන් සහ General Admin",
    "Trainers Online": "Online පුහුණුකරුවන්",
    "QATs Online": "Online QATs",
    "Just now": "දැන්ම",
    "Online Since": "Online සිටින වේලාව",
    "Realtime: appears immediately on login, clears on logout": "සජීවී: login වූ ගමන් පෙනේ, logout වූ ගමන් අයින් වේ",
    "No users are currently online.": "දැනට Online සිටින පරිශීලකයින් කිසිවෙකු නොමැත.",
    "No active trainers or QATs online right now.": "දැනට Online පුහුණුකරුවන් හෝ QATs නොමැත.",
    "No active members online right now.": "දැනට කිසිවෙකු online නොමැත.",
    "No QATs, Department Heads, or General Admin are online right now.": "දැනට Online සිටින QATs හෝ Department Heads / General Admin කිසිවෙකු නොමැත.",
    "Call online QATs, Department Heads, or General Admin directly with audio or video": "Online QATs සහ Heads / General Admin වෙත සෘජුව Audio හෝ Video Call ගන්න",
    "Course Retake Audit Log": "Course Retake විශේෂ අවසර වාර්තාව",
    "Live log of all course retake permissions granted to QATs by Department Heads and Trainers.": "Department Heads සහ Trainers විසින් QAT ලාට Course Retake කිරීමට ලබා දුන් සියලු අවසරයන්ගේ සජීවී වාර්තාව.",
    "No trainer accounts found.": "කිසිදු Trainer ගිණුමක් හමු නොවීය.",
    "No QAT accounts found.": "කිසිදු QAT ගිණුමක් හමු නොවීය.",
    "No retake actions recorded yet.": "තවමත් Retake අවසර වාර්තා නොමැත.",
    "No retake audit logs recorded yet.": "තවමත් Retake අවසර වාර්තා නොමැත.",
    "The following QATs have requested new accounts. Their accounts remain Pending until you confirm them.": "පහත QAT වරුන් නව ගිණුම් සෑදීමට ඉල්ලා ඇත. ඔබ තහවුරු කරන තෙක් ඔවුන්ගේ ගිණුම් Pending තත්ත්වයේ පවතී.",
    "This QAT requested to create an account — do you want to confirm?": "මෙම QAT විසින් ගිණුමක් සෑදීමට ඉල්ලා ඇත — ඔබ ඔහුව තහවුරු කරනවාද?",

    // Common buttons & table headers
    "Confirm": "තහවුරු කරන්න",
    "✓ Confirm": "✓ තහවුරු කරන්න",
    "Reject": "ප්‍රතික්ෂේප කරන්න",
    "✕ Reject": "✕ ප්‍රතික්ෂේප කරන්න",
    "Approve": "අනුමත කරන්න",
    "Decline": "ප්‍රතික්ෂේප කරන්න",
    "Cancel": "අවලංගු කරන්න",
    "Save": "සුරකින්න",
    "Save Changes": "වෙනස්කම් සුරකින්න",
    "Saving...": "සුරැකෙමින් පවතී...",
    "Loading...": "පූරණය වෙමින් පවතී...",
    "Processing...": "සකසමින් පවතී...",
    "Done": "අවසන්",
    "Close": "වසන්න",
    "Delete": "මකන්න",
    "Edit": "සංස්කරණය",
    "View": "බලන්න",
    "Search": "සොයන්න",
    "Actions": "ක්‍රියා",
    "Action": "ක්‍රියාව",
    "Status": "තත්ත්වය",
    "Active": "සක්‍රීය",
    "Pending": "අනුමැතිය බලාපොරොත්තුවෙන්",
    "Disabled": "අක්‍රීයයි",
    "Passed": "සමත්",
    "Failed": "අසමත්",
    "Completed": "සම්පූර්ණයි",
    "Call": "ඇමතුම",
    "Calls": "ඇමතුම්",
    "Department": "දෙපාර්තමේන්තුව",
    "Name": "නම",
    "Full Name": "සම්පූර්ණ නම",
    "Role": "තනතුර",
    "Score": "ලකුණු",
    "Course": "පාඨමාලාව",
    "Date / Time": "දිනය / වේලාව",
    "Granted By (Head / Trainer)": "අවසර දුන්නේ (ප්‍රධානී / පුහුණුකරු)",
    "QAT G ID & Name": "QAT G ID සහ නම",
    "Reset": "යළි සකසන්න",
    "Download Excel": "Excel බාගත කරන්න",
    "Go to Dashboard": "Dashboard වෙත යන්න",
    "Back to Login": "Login වෙත ආපසු",
    "← Back to Login": "← Login වෙත ආපසු",

    // Handover
    "Head Role Handover": "ප්‍රධානී තනතුර පැවරීම",
    "Select Successor": "නව ප්‍රධානියා තෝරන්න",
    "Select an officer to transfer to": "පැවරිය යුතු නිලධාරියා තෝරන්න",
    "Select a Trainer in your department": "ඔබේ Department එකේ Trainer කෙනෙකු තෝරන්න",
    "Deactivate Account (Remove Access)": "ගිණුම අක්‍රිය කරන්න / ප්‍රවේශය ඉවත් කරන්න",
    "Demote to Trainer": "පුහුණුකරු තනතුරට මාරු කරන්න",
    "Enter your password to confirm": "තහවුරු කිරීමට ඔබගේ Password එක ගසන්න",
    "As Main General Admin, you can transfer full General Admin ownership to any Department Head or Trainer.": "ඔබ Main General Admin බැවින්, ඕනෑම Department Head කෙනෙකුට හෝ Trainer කෙනෙකුට පූර්ණ General Admin හිමිකාරිත්වය පැවරිය හැක.",
    "Role transferred successfully!": "තනතුර සාර්ථකව පවරන ලදී!",

    // Courses & Learning Flow
    "Courses created by you.": "ඔබ විසින් නිර්මාණය කරන ලද පාඨමාලා.",
    "You haven't created any courses yet": "ඔබ තවමත් කිසිදු පාඨමාලාවක් සාදා නැත",
    "Click the button below to add a new course.": "නව පාඨමාලාවක් එක් කිරීමට පහත බොත්තම ඔබන්න.",
    "Courses created by you and how many of your QATs have completed them.": "ඔබ විසින් නිර්මාණය කළ පාඨමාලා සහ ඒවා සම්පූර්ණ කළ ඔබගේ QAT ලා ගණන.",
    "You haven't created any courses yet. Go to Add Course to create a new course.": "ඔබ තවමත් පාඨමාලා සාදා නැත. Add Course වෙත ගොස් නව Course එකක් සාදන්න.",
    "Scores for QATs who completed your courses and retake permissions.": "ඔබගේ Courses සම්පූර්ණ කළ QAT ලාගේ ලකුණු සහ Retake අවසර ලබාදීම.",
    "No QAT results have been recorded for your courses yet.": "ඔබගේ පාඨමාලා සඳහා මෙතෙක් QAT ප්‍රතිඵල වාර්තා වී නොමැත.",
    "No completed courses yet.": "ඔබ මෙතෙක් කිසිදු පාඨමාලාවක් සම්පූර්ණ කර නැත.",
    "Course Completed / Attempted": "පාඨමාලාව දැනටමත් අවසන් කර ඇත",
    "📖 Review Video / PDF (No Quiz)": "📖 Video / PDF නැවත බලන්න (Quiz නොමැතිව)",
    "No video or PDF document is attached for reviewing this course.": "මෙම පාඨමාලාවට Review කිරීමට Video හෝ PDF ලේඛනයක් අමුණා නැත.",
    "Forward skipping is not allowed": "Forward Skip කිරීම තහනම්ය",
    "Forward skipping is disabled": "Forward Skip කිරීම තහනම්ය",
    "Skipping is not allowed": "Skip කිරීම තහනම්ය",
    "Opening in a new tab is not allowed": "නව Tab එකකින් විවෘත කිරීම තහනම්ය",
    "Speed / Settings disabled": "Speed / Settings අවහිර කර ඇත",
    "Changing playback speed is not allowed.": "Playback Speed වෙනස් කිරීම තහනම්ය.",
    "⚠️ Skipping the video is disabled! Keyboard arrow keys and seekbar are blocked.": "⚠️ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.",
    "▶ Press Play to watch the video (Forward skipping is disabled)...": "▶ වීඩියෝව නැරඹීමට Play බොත්තම ඔබන්න (Forward Skip කිරීම තහනම්ය)...",
    'The "Next" button unlocks once you finish watching the entire video. Forward skipping is disabled.': 'වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් වූ පසු "Next" බොත්තම සක්‍රිය වේ. Forward Skip කිරීම තහනම්ය.',
    '✓ Video complete! Click "Next" to continue.': '✓ වීඩියෝව සම්පූර්ණයි! "Next" ඔබා ඉදිරියට යන්න.',
    "Watching video...": "වීඩියෝව නරඹන්න...",
    "↺ Please press Play and watch carefully again...": "↺ නැවත Play කර අවධානයෙන් නරඹන්න...",
    "Press Play to watch the video...": "වීඩියෝව Play කර නරඹන්න...",
    "No video attached.": "වීඩියෝවක් අමුණා නැත.",
    "Read the course document (PDF):": "මෙම පාඨමාලාවට අදාළ ලේඛනය (PDF) කියවන්න:",
    "No PDF document attached.": "PDF ලේඛනයක් අමුණා නැත.",
    "Answer all questions and submit within the time limit.": "සියලු ප්‍රශ්න වලට පිළිතුරු සපයා නියමිත කාලය තුළ Submit කරන්න.",
    "No quiz questions for this course.": "මෙම පාඨමාලාවට Quiz ප්‍රශ්න නැත.",
    "You did not pass (Failed)": "ඔබ සමත් වූයේ නැත (Failed)",
    "Your result has been recorded successfully.": "ප්‍රතිඵලය සාර්ථකව පද්ධතියේ සටහන් විය.",
    "Request permission from your Trainer or Department Head to retake this course.": "මෙම පාඨමාලාව නැවත හැදෑරීම සඳහා ඔබගේ Trainer හෝ Department Head ගේ අවසරය ලබාගන්න.",
    "Preview Mode: Admin / Super Admin scores are not recorded.": "Preview Mode: Admin / Super Admin ගේ ලකුණු සටහන් නොවේ.",
    "Use a YouTube (Unlisted) or direct MP4 link for exact pause, resume, and rewind at Pause Points 1, 2, and 3.": "Pause Point 1, 2, 3 හරියටම pause / resume / rewind වීමට YouTube (Unlisted) හෝ Direct MP4 link එකක් භාවිතා කරන්න.",
    "The video will pause at each configured timestamp and display the questions.": "සකසා ඇති timestamp එකේදී video එක නතර වී ප්‍රශ්න පෙන්වයි.",
    "You can optionally attach an image to each question.": "අවශ්‍ය නම් එක් එක් ප්‍රශ්නයට පින්තූරයක් එක් කළ හැක.",

    // Auth, Forgot Password, Settings, Recovery Codes, Data Management
    "Login": "පිවිසෙන්න",
    "Sign up": "ලියාපදිංචි වන්න",
    "Forgot Password?": "මුරපදය අමතකද?",
    "Verify & Reset": "තහවුරු කර සකසන්න",
    "Request Admin Help": "Admin උදව් ඉල්ලන්න",
    "Verify Account": "ගිණුම තහවුරු කරන්න",
    "Update Password": "මුරපදය යාවත්කාලීන කරන්න",
    "Reset Password": "මුරපදය Reset කරන්න",
    "Password Reset Requests": "මුරපද Reset ඉල්ලීම්",
    "New Password": "නව මුරපදය",
    "Confirm New Password": "නව මුරපදය තහවුරු කරන්න",
    "Current Password": "වත්මන් මුරපදය",
    "Registered Email": "ලියාපදිංචි Email",
    "Contact Number": "දුරකථන අංකය",
    "Enter only if you want to change the password.": "Password වෙනස් කිරීමට අවශ්‍ය නම් පමණක් ඇතුල් කරන්න.",
    "Profile Picture": "පැතිකඩ ඡායාරූපය",
    "Privacy Settings": "රහස්‍යතා සැකසුම්",
    "Show Online Status": "Online තත්ත්වය පෙන්වන්න",
    "Help & Support / Feedback": "උදව් සහ සහය / ප්‍රතිචාර",
    "Personal Recovery Codes (General Admin Only)": "පෞද්ගලික Recovery Codes (General Admin සඳහා පමණි)",
    "Generate Recovery Codes": "Recovery Codes සාදන්න",
    "Regenerate Codes": "නව Codes සාදන්න",
    "Copy All": "සියල්ල Copy කරන්න",
    "I Saved Them": "මම සුරැකුවා",
    "One-Time Recovery Code": "එක් වරක් භාවිත කරන Recovery Code",
    "Verify Recovery Code": "Recovery Code තහවුරු කරන්න",
    "If you forget your password, use one of these 6 single-use codes via Login → Forgot Password? to reset it yourself without contacting the Developer.": "Password අමතක වුවහොත් Developer ව සම්බන්ධ නොකර, Login → Forgot Password? හරහා තනියම reset කරගැනීමට මෙම one-time codes 6ක් භාවිත කළ හැක.",
    "These codes will not be shown again! Please copy or download them now and keep them in a safe private place. Each code can only be used once.": "මේ codes නැවත පෙන්වන්නේ නැත! කරුණාකර දැන්ම Copy හෝ Download කර ආරක්ෂිත පෞද්ගලික ස්ථානයක සුරකින්න. එක් code එකක් භාවිත කළ හැක්කේ එක් වරක් පමණි.",
    "Select Trainer to Approve Account": "ගිණුම තහවුරු කළ යුතු පුහුණුකරු තෝරන්න",
    "-- Select Your Trainer --": "-- පුහුණුකරු තෝරන්න --",
    "Your account will become active once approved by your selected Trainer.": "ඔබ තෝරන ලද පුහුණුකරු විසින් තහවුරු කළ පසු ඔබගේ ගිණුම සක්‍රීය වේ.",
    "Account Pending Confirmation": "ගිණුම තහවුරු කිරීම බලාපොරොත්තුවෙන්",
    "You will be signed in automatically as soon as your Trainer approves it.": "Trainer තහවුරු කළ වහාම ස්වයංක්‍රීයව ඔබගේ ගිණුමට පිවිසෙනු ඇත.",
    "After creating your account, it will remain Pending until confirmed by your Trainer.": "ගිණුම සෑදූ පසු Trainer විසින් තහවුරු (Confirm) කරන තෙක් ඔබගේ ගිණුම Pending තත්ත්වයේ පවතී.",
    "Complete Excel report with personal details and O/L, A/L, and Higher Education qualifications for all Super Admins, Admins, and QATs in the system.": "මුළු පද්ධතියේම සිටින සියලුම Super Admins, Admins සහ QATs ලාගේ පුද්ගලික තොරතුරු සහ O/L, A/L, Higher Education සුදුසුකම් සහිත සම්පූර්ණ Excel වාර්තාව.",
    "Download a full JSON backup of the entire database including Courses, Questions, Results, Users, and Retake Audit Logs.": "Courses, Questions, Results, Users සහ Retake Audit Logs ඇතුළු සම්පූර්ණ දත්ත ගබඩාවේ Full JSON Backup එක බාගත කිරීම.",
    "Offline — User must be online to call": "Offline — Call කරන්න පරිශීලකයා Online සිටිය යුතුයි"
  };

  // Legacy mixed Sinhala/English HTML strings -> Clean Pure English
  var MIXED_TO_EN = {
    // From your screenshots
    "දැනට Online සිටින පරිශීලකයින් කිසිවෙකු නොමැත.": "No users are currently online.",
    "Pause timestamp එකේදී video එක නතර වී ප්‍රශ්න අසයි.": "The video will pause at each configured timestamp and display the questions.",
    "ප්‍රශ්නයට අදාළව පින්තූර (Images) එක් කළ හැක.": "You can optionally attach an image to each question.",
    "▶ වීඩියෝව නැරඹීමට Play බොත්තම ඔබන්න (Forward Skip කිරීම තහනම්ය)...": "▶ Press Play to watch the video (Forward skipping is disabled)...",
    "වීඩියෝව නැරඹීමට Play බොත්තම ඔබන්න (Forward Skip කිරීම තහනම්ය)...": "Press Play to watch the video (Forward skipping is disabled)...",
    "⚠️ වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.": "⚠️ Skipping the video is disabled! Keyboard arrow keys and seekbar are blocked.",
    "වීඩියෝව Skip කිරීම තහනම්! Keyboard arrow keys සහ Seekbar අවහිර කර ඇත.": "Skipping the video is disabled! Keyboard arrow keys and seekbar are blocked.",
    "Forward Skip කිරීම තහනම්ය": "Forward skipping is not allowed",
    "Skip කිරීම තහනම්ය": "Skipping is not allowed",
    "නව Tab එකකින් විවෘත කිරීම තහනම්ය": "Opening in a new tab is not allowed",
    "නව Tab එකකින් විවෘත කිරීම තහනම්ය.": "Opening in a new tab is not allowed.",
    "Speed / Settings අවහිර කර ඇත": "Speed / Settings disabled",
    "Playback Speed වෙනස් කිරීම තහනම්ය.": "Changing playback speed is not allowed.",
    "Password අමතක වුවහොත් Developer ව සම්බන්ධ නොකර, Login → Forgot Password? හරහා තනියම reset කරගැනීමට මෙම one-time codes 6ක් භාවිත කළ හැක.": "If you forget your password, use one of these 6 single-use codes via Login → Forgot Password? to reset it yourself without contacting the Developer.",
    "මේ codes නැවත පෙන්වන්නේ නැත! කරුණාකර දැන්ම Copy හෝ Download කර ආරක්ෂිත පෞද්ගලික ස්ථානයක සුරකින්න. එක් code එකක් භාවිත කළ හැක්කේ එක් වරක් පමණි.": "These codes will not be shown again! Please copy or download them now and keep them in a safe private place. Each code can only be used once.",

    // Other standalone HTML pages
    "Realtime: login වූ ගමන් පෙනේ, logout වූ ගමන් අයින් වේ": "Realtime: appears immediately on login, clears on logout",
    "Course Retake Audit Log (විශේෂ අවසර වාර්තාව)": "Course Retake Audit Log",
    "දැන් කිසිවෙකු online නෑ (No active members online)": "No active trainers or QATs online right now.",
    "කිසිදු Trainer ගිණුමක් හමු නොවීය (No trainer accounts found)": "No trainer accounts found.",
    "කිසිදු QAT ගිණුමක් හමු නොවීය (No QAT accounts found)": "No QAT accounts found.",
    "ඔබ මෙතෙක් කිසිදු පාඨමාලාවක් සම්පූර්ණ කර නැත (No completed courses yet).": "No completed courses yet.",
    "ඔබ විසින් නිර්මාණය කරන ලද පාඨමාලා (Courses created by you).": "Courses created by you.",
    "Select Trainer to Approve Account (ගිණුම තහවුරු කළ යුතු පුහුණුකරු)": "Select Trainer to Approve Account",
    "-- Select Your Trainer (පුහුණුකරු තෝරන්න) --": "-- Select Your Trainer --",
    "Select Successor (නව ප්‍රධානියා)": "Select Successor",
    "Deactivate Account (ගිණුම අක්‍රිය කරන්න / ඉවත් වන්න)": "Deactivate Account (Remove Access)",
    "Demote to Trainer (පුහුණුකරු තනතුරට මාරු කරන්න)": "Demote to Trainer",
    "✓ තහවුරු කරන්න (Confirm)": "✓ Confirm",
    "✕ ප්‍රතික්ෂේප කරන්න (Reject)": "✕ Reject",
    "පාඨමාලාව දැනටමත් අවසන් කර ඇත (Course Completed / Attempted)": "Course Completed / Attempted",
    "📖 Review Video / PDF (Quiz නොමැතිව නරඹන්න)": "📖 Review Video / PDF (No Quiz)",
    "ඔබ සමත් වූයේ නැත (Failed)": "You did not pass (Failed)",
    "සාර්ථකව සමත් වී ඇත (Passed)": "Passed",
    "අසමත් වී ඇත (Failed)": "Failed",
    "Trainer විසින් ඔබගේ ගිණුම් ඉල්ලීම ප්‍රතික්ෂේප කර හෝ ඉවත් කර ඇත. (Your registration request was declined by the Trainer.)": "Your registration request was declined or removed by the Trainer.",
    "Trainer විසින් ඔබගේ ගිණුම් ඉල්ලීම ප්‍රතික්ෂේප කර ඇත. (Your registration request was declined.)": "Your registration request was declined by the Trainer.",
    "Password වෙනස් කිරීමට අවශ්‍ය නම් පමණක් මෙතනට ඇතුල් කරන්න.": "Enter only if you want to change the password.",
    "Pause Point 1, 2, 3 හරියටම pause / resume / rewind වීමට YouTube (Unlisted) හෝ Direct MP4 link එකක් භාවිතා කරන්න.": "Use a YouTube (Unlisted) or direct MP4 link for exact pause, resume, and rewind at Pause Points 1, 2, and 3.",
    "වීඩියෝව සම්පූර්ණයෙන්ම නරඹා අවසන් කළ යුතුය.": "Please finish watching the entire video first.",
    "වීඩියෝවක් අමුණා නැත.": "No video attached.",
    "PDF ලේඛනයක් අමුණා නැත.": "No PDF document attached.",
    "මෙම පාඨමාලාවට Quiz ප්‍රශ්න නැත.": "No quiz questions for this course.",
    "සියලු ප්‍රශ්න වලට පිළිතුරු සපයා නියමිත කාලය තුළ Submit කරන්න.": "Answer all questions and submit within the time limit.",
    "මෙම පාඨමාලාවට අදාළ ලේඛනය (PDF) කියවන්න:": "Read the course document (PDF):",
    "ප්‍රතිඵලය සාර්ථකව පද්ධතියේ සටහන් විය.": "Your result has been recorded successfully.",
    "මෙම පාඨමාලාව නැවත හැදෑරීම සඳහා ඔබගේ Trainer හෝ Department Head ගේ අවසරය ලබාගන්න.": "Request permission from your Trainer or Department Head to retake this course.",
    "කරුණාකර පිළිතුරක් තෝරන්න.": "Please select an answer.",
    "✓ නිවැරදියි! වීඩියෝව සම්පූර්ණයි.": "✓ Correct! Video complete.",
    "✓ නිවැරදියි! වීඩියෝව ඉදිරියට ධාවනය වේ.": "✓ Correct! Continuing the video.",
    "✗ වැරදියි! වීඩියෝව නැවත මුල සිට අවධානයෙන් නරඹන්න.": "✗ Incorrect! Please watch the video carefully again from the beginning.",
    "✗ වැරදියි! 1 වෙනි Checkpoint එකෙන් පසු කොටස නැවත අවධානයෙන් නරඹන්න.": "✗ Incorrect! Please watch the section after Checkpoint 1 carefully again."
  };

  // Safe inline fragment fallbacks (handles <b>Play</b>, <b>Forward Skip</b>, etc.)
  var MIXED_NODE_FRAGMENTS = [
    ["▶ වීඩියෝව නැරඹීමට", "▶ Press"],
    ["වීඩියෝව නැරඹීමට", "Press"],
    ["බොත්තම ඔබන්න (", "to watch ("],
    ["කිරීම තහනම්ය)...", "is disabled)..."],
    ["කිරීම තහනම්!", "is disabled!"],
    ["කිරීම තහනම්ය.", "is not allowed."],
    ["කිරීම තහනම්ය", "is not allowed"],
    ["⚠️ වීඩියෝව", "⚠️ Video"],
    ["වීඩියෝව", "Video"],
    ["සහ", "and"],
    ["අවහිර කර ඇත.", "are blocked."]
  ];

  var SI_TO_EN = Object.create(null);
  Object.keys(MIXED_TO_EN).forEach(function (k) { SI_TO_EN[norm(k)] = MIXED_TO_EN[k]; });
  Object.keys(EN_TO_SI).forEach(function (en) {
    var si = norm(EN_TO_SI[en]);
    if (si && !SI_TO_EN[si]) SI_TO_EN[si] = en;
  });

  var NORM_EN_TO_SI = Object.create(null);
  Object.keys(EN_TO_SI).forEach(function (en) { NORM_EN_TO_SI[norm(en)] = EN_TO_SI[en]; });

  var SI_PATTERNS = [
    [/^(\d+) min ago$/, function (m) { return "විනාඩි " + m + " කට පෙර"; }],
    [/^(\d+) Pending$/, function (n) { return n + "ක් Pending"; }],
    [/^Pending Reset Request \((\d+)\)$/, function (n) { return "බලාපොරොත්තු වන Reset ඉල්ලීම් (" + n + ")"; }],
    [/^Password Reset Requests \((\d+)\)$/, function (n) { return "මුරපද Reset ඉල්ලීම් (" + n + ")"; }],
    [/^QAT Account Confirmation Requests \((\d+)\)$/, function (n) { return "QAT ගිණුම් තහවුරු කිරීමේ ඉල්ලීම් (" + n + ")"; }],
    [/^Scope: All Departments \(General Admin\)$/, function () { return "විෂය පථය: සියලුම දෙපාර්තමේන්තු (General Admin)"; }],
    [/^Scope: (.+) Department$/, function (d) { return "විෂය පථය: " + d + " දෙපාර්තමේන්තුව"; }],
    [/^As (.+) Department Head, you can transfer this role to a Trainer in your department\.$/, function (d) { return "ඔබ " + d + " Department Head බැවින්, ඔබේ Department එකේ Trainer කෙනෙකුට මෙම තනතුර පැවරිය හැක."; }],
    [/^Correct: (\d+)$/, function (n) { return "නිවැරදි: " + n; }],
    [/^Wrong: (\d+)$/, function (n) { return "වැරදි: " + n; }]
  ];

  var MIXED_TO_EN_PATTERNS = [
    [/^ඔබ (.+?) Department Head බැවින්, .*$/, function (_, d) { return "As " + d + " Department Head, you can transfer this role to a Trainer in your department."; }],
    [/^Trainer \((.+?)\) වෙත ඔබගේ තහවුරු කිරීමේ ඉල්ලීම යොමු කෙරේ\.$/, function (_, id) { return "Your confirmation request will be sent to Trainer (" + id + ")."; }],
    [/^QAT (.+?) ගිණුම සාර්ථකව තහවුරු කරන ලදී!$/, function (_, w) { return "QAT " + w + " account has been confirmed successfully!"; }],
    [/^QAT \((.+?)\) ඉල්ලීම ප්‍රතික්ෂේප කරන ලදී\.$/, function (_, id) { return "QAT (" + id + ") registration request was rejected."; }],
    [/^අවසර නැත: මෙම පාඨමාලාව (.+?) Department එකට අයත් නොවේ\.$/, function (_, d) { return "Access denied: This course does not belong to the " + d + " Department."; }]
  ];

  var origText = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var origAttr = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var origInline = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var applying = false;

  function getLang() {
    try { return localStorage.getItem(STORAGE_KEY) === "si" ? "si" : "en"; } catch (e) { return "en"; }
  }
  var currentLang = getLang();

  function setLang(next) {
    currentLang = next === "si" ? "si" : "en";
    try { localStorage.setItem(STORAGE_KEY, currentLang); } catch (e) {}
    document.documentElement.lang = currentLang;
    updateToggleButtons();
    runTranslate(document.body);
  }

  function isToggle(el) {
    if (!el || el.nodeType !== 1 || !el.matches) return false;
    try { return el.matches(TOGGLE_SELECTOR); } catch (e) { return false; }
  }

  function shouldSkip(el) {
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (SKIP_TAGS[cur.tagName]) return true;
      if (cur.hasAttribute("data-no-translate") || isToggle(cur)) return true;
      if (cur.classList && cur.classList.contains("font-mono")) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function hasInteractiveChildren(el) {
    return Boolean(el.querySelector && el.querySelector("input,button,select,textarea,a,svg,img,iframe,video"));
  }

  function toEnglish(input) {
    var lead = (input.match(/^\s*/) || [""])[0];
    var trail = (input.match(/\s*$/) || [""])[0];
    var core = norm(input);
    if (!core || !SINHALA_RE.test(core)) return input;
    if (SI_TO_EN[core]) return lead + SI_TO_EN[core] + trail;
    for (var i = 0; i < MIXED_TO_EN_PATTERNS.length; i++) {
      var r = MIXED_TO_EN_PATTERNS[i];
      if (r[0].test(core)) return lead + core.replace(r[0], r[1]) + trail;
    }
    var replaced = core;
    for (var j = 0; j < MIXED_NODE_FRAGMENTS.length; j++) {
      var pair = MIXED_NODE_FRAGMENTS[j];
      if (replaced.indexOf(pair[0]) !== -1) {
        replaced = replaced.split(pair[0]).join(pair[1]);
      }
    }
    if (replaced !== core) return lead + replaced + trail;
    return input;
  }

  function toSinhala(input) {
    var lead = (input.match(/^\s*/) || [""])[0];
    var trail = (input.match(/\s*$/) || [""])[0];
    var core = norm(input);
    if (!core) return input;
    var enCore = SI_TO_EN[core] || core;
    if (NORM_EN_TO_SI[enCore]) return lead + NORM_EN_TO_SI[enCore] + trail;
    for (var i = 0; i < SI_PATTERNS.length; i++) {
      var m = enCore.match(SI_PATTERNS[i][0]);
      if (m) return lead + SI_PATTERNS[i][1].apply(null, m.slice(1)) + trail;
    }
    return input;
  }

  // Translate whole inline containers containing <b>/<strong> split text nodes cleanly
  function tryInlineContainer(el) {
    if (!el || el.nodeType !== 1 || !INLINE_BLOCK_TAGS[el.tagName]) return false;
    if (!el.children || el.children.length === 0 || hasInteractiveChildren(el)) return false;

    if (origInline && origInline.has(el)) {
      var saved = origInline.get(el);
      var out = currentLang === "si" ? saved.si : saved.en;
      if (el.textContent !== out) el.textContent = out;
      return true;
    }

    var full = norm(el.textContent || "");
    if (!full) return false;
    var enMatch = SI_TO_EN[full];
    var siMatch = NORM_EN_TO_SI[enMatch || full];
    if (enMatch && siMatch) {
      if (origInline) origInline.set(el, { en: enMatch, si: siMatch });
      el.textContent = currentLang === "si" ? siMatch : enMatch;
      return true;
    }
    return false;
  }

  function applyText(node) {
    if (!node.parentElement || shouldSkip(node.parentElement)) return;
    var val = node.nodeValue || "";
    if (!val.trim()) return;
    if (origText) {
      if (!origText.has(node)) origText.set(node, toEnglish(val));
      var base = origText.get(node);
      var out = currentLang === "si" ? toSinhala(base) : base;
      if (out !== val) node.nodeValue = out;
    } else {
      var t = currentLang === "si" ? toSinhala(val) : toEnglish(val);
      if (t !== val) node.nodeValue = t;
    }
  }

  function applyAttrs(el) {
    if (!el || el.nodeType !== 1 || shouldSkip(el)) return;
    var store = origAttr ? origAttr.get(el) : null;
    for (var i = 0; i < TRANSLATED_ATTRS.length; i++) {
      var attr = TRANSLATED_ATTRS[i];
      var val = el.getAttribute(attr);
      if (!val || !val.trim()) continue;
      if (origAttr) {
        if (!store) { store = Object.create(null); origAttr.set(el, store); }
        if (store[attr] === undefined) store[attr] = toEnglish(val);
        var out = currentLang === "si" ? toSinhala(store[attr]) : store[attr];
        if (out !== val) el.setAttribute(attr, out);
      } else {
        var t = currentLang === "si" ? toSinhala(val) : toEnglish(val);
        if (t !== val) el.setAttribute(attr, t);
      }
    }
  }

  function translateSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1 || shouldSkip(root)) return;
    applyAttrs(root);
    if (tryInlineContainer(root)) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    var n = w.nextNode();
    while (n) {
      if (n.nodeType === 1) {
        applyAttrs(n);
        tryInlineContainer(n);
      } else if (n.nodeType === 3) {
        applyText(n);
      }
      n = w.nextNode();
    }
  }

  function runTranslate(root) {
    if (applying || !root) return;
    applying = true;
    try { translateSubtree(root); } finally { applying = false; }
  }

  function updateToggleButtons() {
    var els = document.querySelectorAll(TOGGLE_SELECTOR);
    for (var i = 0; i < els.length; i++) {
      els[i].setAttribute("data-no-translate", "1");
      var label = currentLang === "si" ? "English" : "සිංහල";
      var spans = els[i].querySelectorAll("span");
      if (spans.length > 0) spans[spans.length - 1].textContent = label;
      else els[i].textContent = label;
    }
  }

  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(TOGGLE_SELECTOR) : null;
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setLang(currentLang === "si" ? "en" : "si");
  }, true);

  document.addEventListener("pointerenter", function (e) {
    if (e.target && e.target.nodeType === 1 && e.target.hasAttribute && e.target.hasAttribute("title")) {
      applying = true;
      try { applyAttrs(e.target); } finally { applying = false; }
    }
  }, true);

  function start() {
    if (!document.body) return;
    document.documentElement.lang = currentLang;
    updateToggleButtons();
    runTranslate(document.body);
    new MutationObserver(function (muts) {
      if (applying) return;
      applying = true;
      try {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === "characterData" && m.target.nodeType === 3) {
            if (origText) origText.set(m.target, toEnglish(m.target.nodeValue || ""));
            applyText(m.target);
          } else if (m.type === "childList") {
            for (var j = 0; j < m.addedNodes.length; j++) translateSubtree(m.addedNodes[j]);
            updateToggleButtons();
          } else if (m.type === "attributes" && m.target.nodeType === 1 && m.attributeName) {
            if (origAttr) {
              var s = origAttr.get(m.target) || Object.create(null);
              s[m.attributeName] = toEnglish(m.target.getAttribute(m.attributeName) || "");
              origAttr.set(m.target, s);
            }
            applyAttrs(m.target);
          }
        }
      } finally {
        applying = false;
      }
    }).observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: TRANSLATED_ATTRS
    });
  }

  window.GSS_LANG = {
    get: getLang,
    set: setLang,
    toggle: function () { setLang(currentLang === "si" ? "en" : "si"); },
    translate: function () { runTranslate(document.body); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
