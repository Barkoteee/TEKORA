import { Finding, Severity } from './types.ts';

export interface PlainThreatGuidance {
  plainTitle: string;
  urgencyPlain: string;
  whoShouldHelp: string;
  whatItMeans: string;
  whatToDo: string;
}

const RULE_GUIDANCE: Record<string, Omit<PlainThreatGuidance, 'urgencyPlain'>> = {
  tls_handshake_failed: {
    plainTitle: 'The website security padlock could not connect',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'When visitors open your website, their web browser tries to set up a private, locked connection first. Right now that safety check is failing, which can stop customers from opening your website or trigger a big warning screen.',
    whatToDo:
      'Contact your hosting company or web developer right away and ask them to check your website security certificate (SSL/HTTPS) and make sure secure web traffic (port 443) is turned on and reachable.',
  },
  tls_untrusted_certificate: {
    plainTitle: 'Web browsers do not recognize or trust your website safety pass',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'Every trusted website carries a digital safety pass (called an SSL certificate) issued by a recognized authority. Yours is either self-made, incomplete, or mismatched, so visitors see a scary "Your connection is not private" warning that drives customers away.',
    whatToDo:
      'Ask your hosting company or web developer to install a proper, trusted SSL certificate (such as a standard hosting certificate or Let\'s Encrypt) along with its full certificate chain so browsers show the normal padlock.',
  },
  tls_certificate_expired: {
    plainTitle: 'Your website safety pass has expired',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'Your website\'s digital safety certificate has passed its expiry date. Most modern browsers will block customers from entering your site and warn them that the site may not be safe.',
    whatToDo:
      'Treat this as urgent: ask your hosting provider or web developer to renew the website security certificate immediately and turn on automatic renewal so it never expires again.',
  },
  tls_expiring_soon_critical: {
    plainTitle: 'Your website safety pass is about to expire within days',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'Your site is still working right now, but its security certificate will run out very soon. Once the deadline passes, visitors will suddenly see security warning screens.',
    whatToDo:
      'Ask your hosting provider or developer today to renew the SSL certificate right away and confirm that automatic renewal is switched on.',
  },
  tls_expiring_30d: {
    plainTitle: 'Your website safety pass expires within 30 days',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'Your site\'s security certificate has less than a month left before expiry. Most hosts renew this automatically, but if auto-renewal fails, customers could be locked out.',
    whatToDo:
      'Send a quick reminder to your hosting company or web developer to confirm automatic certificate renewal is working properly before the expiry date arrives.',
  },
  tls_legacy_protocol: {
    plainTitle: 'Your website still accepts outdated, weak security connections',
    whoShouldHelp: 'Your hosting provider or web developer',
    whatItMeans:
      'Your site allows older connection methods (from years ago) that security experts no longer consider safe. Modern phones and browsers already use newer protection, so keeping the old ones open leaves an unnecessary weak spot.',
    whatToDo:
      'Ask your hosting provider or web developer to turn off outdated security versions (TLS 1.0 and 1.1) and keep only modern encrypted connections enabled (TLS 1.2 and 1.3).',
  },
  missing_http_https_redirect: {
    plainTitle: 'Visitors typing the plain address are not moved to the locked version automatically',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'If someone types your website address without "https://" first, the site answers over an unlocked connection instead of automatically sending them to the private, locked version. Information sent on that first page load is less protected.',
    whatToDo:
      'Ask your developer or hosting support to set up an automatic redirect so anyone visiting the unlocked address (HTTP) is immediately sent to the secure padlock address (HTTPS).',
  },
  https_not_enforced: {
    plainTitle: 'Your website runs without privacy encryption (no padlock)',
    whoShouldHelp: 'Your hosting provider or website developer',
    whatItMeans:
      'Information moving between your visitors and your website—such as login details, contact forms, or customer messages—can travel in plain view across public networks, and browsers will label the site "Not Secure".',
    whatToDo:
      'Ask your hosting provider or web developer to turn on a free or standard SSL/HTTPS certificate for your domain and redirect all traffic to the encrypted HTTPS version.',
  },
  missing_hsts: {
    plainTitle: 'Browsers are not reminded to always stick to the locked website',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'Even when your website has HTTPS, without this setting a visitor\'s browser might briefly try the unlocked address first—especially on public café or hotel Wi-Fi—where an attacker could try to intercept the first connection.',
    whatToDo:
      'Once you are sure every page of your website works properly over HTTPS, ask your web developer to enable strict HTTPS enforcement (called HSTS) on your server or CDN.',
  },
  missing_csp: {
    plainTitle: 'There is no safety list controlling which scripts can run on your pages',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'Your website currently does not tell visitors\' web browsers which outside scripts or code are approved to run. If a bug or third-party plugin is ever abused, browsers will not know to block unauthorized code from running on your customers\' screens.',
    whatToDo:
      'Ask your web developer to add a "Content Security Policy" safety rule that lists only the trusted websites and script sources your site actually uses (first test it in report-only mode so nothing breaks).',
  },
  weak_csp_unsafe_inline: {
    plainTitle: 'Your script safety rule is set too loosely',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'Your website has a script safety rule turned on, but it allows any inline script to run directly inside the page. That weakens the protection if harmful code is ever slipped into a page.',
    whatToDo:
      'Share this note with your web developer and ask them to tighten the Content Security Policy when they next update the site by replacing broad inline permissions with safer approved script rules.',
  },
  missing_x_content_type_options: {
    plainTitle: 'Browsers are allowed to guess file types on their own',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'Sometimes a browser tries to be helpful by guessing what kind of file your website just sent (for example treating a harmless upload or text file as runnable code). Turning off guessing prevents that trick.',
    whatToDo:
      'Ask your developer or hosting support to add the simple "nosniff" browser header across your website—it takes a couple of minutes and does not affect how your site looks.',
  },
  missing_frame_protection: {
    plainTitle: 'Other websites could disguise your site inside a hidden frame',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'Without frame protection, another website could place your real website inside an invisible window and trick visitors into clicking buttons they did not mean to click (sometimes called clickjacking).',
    whatToDo:
      'Ask your web developer or hosting support to block other sites from embedding your pages in a frame unless you specifically allow it.',
  },
  missing_referrer_policy: {
    plainTitle: 'Clicking outside links may share more of your page address than needed',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'When a visitor clicks a link from your website to another website, the browser sends along the address they came from. Adding a privacy rule limits how much of your internal page address is shared with outside websites.',
    whatToDo:
      'Ask your web developer to set a standard privacy-friendly Referrer-Policy on your website responses so outside sites only see your main domain name.',
  },
  x_powered_by_disclosure: {
    plainTitle: 'Your website advertises the exact software running behind the scenes',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'Your server includes a small label telling anyone who looks which exact web framework or software version powers your site. Automated scanners use those clues to look for known weaknesses.',
    whatToDo:
      'Ask your web developer or hosting administrator to hide the "X-Powered-By" software banner from your website responses.',
  },
  server_version_disclosure: {
    plainTitle: 'Your web server shares its exact software version in public replies',
    whoShouldHelp: 'Your hosting provider or server administrator',
    whatItMeans:
      'Your website replies include a public header showing the exact web server name and version number. Sharing exact version numbers makes it much easier for attackers to match your server against lists of older software bugs.',
    whatToDo:
      'Ask your hosting team or developer to hide detailed version numbers from the web server "Server" header (for example disabling server signature/tokens).',
  },
  meta_generator_disclosure: {
    plainTitle: 'Your webpage source lists the exact website builder and version used',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'A hidden tag near the top of your website HTML openly names the CMS or website software version powering the page. Attackers scan for this tag automatically.',
    whatToDo:
      'Keep the software updated to its latest stable version, and ask your developer to remove the public generator version tag from the HTML head.',
  },
  known_vuln_advisory: {
    plainTitle: 'Your website appears to run an older software version with published security fixes',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'Based on the software version your website openly advertises, that version is older and appears on public security watchlists where updates or patches have already been released.',
    whatToDo:
      'Ask your developer or hosting administrator to check the exact installed version of that software and update it to a supported, patched release (or confirm vendor backport patches are applied).',
  },
  dns_missing_spf: {
    plainTitle: 'Your domain has no public list of approved email senders',
    whoShouldHelp: 'Your email / IT administrator or domain provider',
    whatItMeans:
      'Without this domain email setting (called an SPF record), it is much easier for scammers to send fake emails pretending to come from "@yourcompany.com", which harms customer trust and can cause your real business emails to land in spam folders.',
    whatToDo:
      'Ask whoever manages your domain name or business email (such as Google Workspace, Microsoft 365, or your hosting panel) to add an SPF record listing the services allowed to send email for your company.',
  },
  dns_dmarc_monitor_only: {
    plainTitle: 'Your fake-email protection is only watching, not stopping spoofed emails',
    whoShouldHelp: 'Your email / IT administrator or domain provider',
    whatItMeans:
      'You already have a domain email protection rule (DMARC) switched on in "watch-only" mode. That helps you spot problems, but receiving mail systems are not yet told to block or quarantine fake emails pretending to be your business.',
    whatToDo:
      'Once your IT or email administrator confirms all your legitimate email tools (office mail, newsletters, invoices) are sending cleanly, ask them to upgrade your DMARC setting from monitoring ("none") to quarantine or reject.',
  },
  dns_missing_dmarc: {
    plainTitle: 'Receiving mail providers have no rule on how to handle fake emails using your name',
    whoShouldHelp: 'Your email / IT administrator or domain provider',
    whatItMeans:
      'If scammers send fraudulent emails using your company domain name, email providers like Gmail or Outlook do not have clear instructions from you to block or flag those fakes.',
    whatToDo:
      'Ask your domain or email administrator to publish a DMARC record on your domain—start in monitoring or quarantine mode once your official email senders are listed, and add an address to receive summary reports.',
  },
  public_env_file_exposed: {
    plainTitle: 'A private website settings file (.env) is open for anyone on the internet to read',
    whoShouldHelp: 'Your website developer and hosting provider immediately',
    whatItMeans:
      'This is an urgent leak. A ".env" file normally sits behind closed doors because it holds database passwords, payment or email keys, and internal system secrets. Right now anyone who visits that link can read it.',
    whatToDo:
      'Take two urgent steps today: (1) Ask your developer or host to remove or block public access to the "/.env" file immediately, and (2) Change/rotate every password, API key, and secret stored inside that file right away because others may have already seen it.',
  },
  public_git_exposed: {
    plainTitle: 'Internal website code history (.git folder) is publicly readable',
    whoShouldHelp: 'Your website developer and hosting provider immediately',
    whatItMeans:
      'Your website\'s hidden version-history folder was accidentally uploaded to the public web folder. Someone from outside could download internal code structure, hidden pages, or old passwords stored in past changes.',
    whatToDo:
      'Ask your developer or hosting company right away to delete the ".git" folder from the public website folder and configure the web server to block all access to hidden dot-folders.',
  },
  directory_listing_enabled: {
    plainTitle: 'Website folders show a browsable list of files to visitors',
    whoShouldHelp: 'Your website developer or hosting provider',
    whatItMeans:
      'When someone visits a folder on your site that does not have a welcome page, the server displays a plain list of all files inside—like opening a filing cabinet in the lobby. Old backups or internal documents placed there could be seen easily.',
    whatToDo:
      'Ask your hosting provider or web developer to switch off automatic directory listing on your web server so visitors cannot browse raw folders.',
  },
  public_source_maps_exposed: {
    plainTitle: 'Readable blueprint files for your website code are left public',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'While this does not break your site directly, ".map" blueprint files let anyone read the original developer notes, file structure, and unbundled front-end code cleanly.',
    whatToDo:
      'Ask your web developer to stop uploading public ".map" files to the live website when deploying updates (or keep them private inside an internal error-tracking tool).',
  },
  cors_arbitrary_origin_credentials: {
    plainTitle: 'Other websites may be allowed to read private logged-in user data',
    whoShouldHelp: 'Your website or backend developer',
    whatItMeans:
      'Your server trusts any outside website address that asks for logged-in data. If a signed-in customer or admin visits a malicious link in another tab, that site could silently read their private account data.',
    whatToDo:
      'Ask your developer to lock down CORS (Access-Control-Allow-Origin) so only your own trusted website domains are allowed, instead of echoing back whatever website asks.',
  },
  insecure_http_form_action: {
    plainTitle: 'A form on your locked website sends customer inputs over an unlocked link',
    whoShouldHelp: 'Your website developer',
    whatItMeans:
      'Even though the webpage itself opens with the HTTPS security padlock, one of its forms sends submitted data to an old "http://" address without encryption.',
    whatToDo:
      'Ask your developer to update every form submission address ("action" URL) on the page to use "https://" so customer details always stay encrypted.',
  },
  public_phpinfo_exposed: {
    plainTitle: 'A server diagnostics page showing internal settings is open to everyone',
    whoShouldHelp: 'Your website developer or hosting administrator',
    whatItMeans:
      'A test file ("phpinfo.php") was left on the live website. It prints detailed server configuration, internal folder paths, and sometimes sensitive system settings for anyone who opens it.',
    whatToDo:
      'Ask your developer or hosting support to delete "phpinfo.php" from the public website folder immediately.',
  },
  public_api_docs_exposed: {
    plainTitle: 'A full blueprint of your internal website API endpoints is public',
    whoShouldHelp: 'Your backend or website developer',
    whatItMeans:
      'Your server publishes an OpenAPI/Swagger schema listing all internal routes, inputs, and admin endpoints, making it much easier for attackers to find sensitive functions.',
    whatToDo:
      'Ask your developer to require login or disable public Swagger/OpenAPI JSON documentation on your live production website.',
  },
  wordpress_user_enum_exposed: {
    plainTitle: 'Your website openly lists author and administrator usernames',
    whoShouldHelp: 'Your website developer or WordPress administrator',
    whatItMeans:
      'A built-in WordPress endpoint prints the login usernames of accounts that publish pages, giving attackers half of what they need for password-guessing attacks.',
    whatToDo:
      'Ask your WordPress developer to restrict "/wp-json/wp/v2/users" to signed-in users and ensure every administrator account uses a strong unique password and two-factor authentication.',
  },
  public_backup_archive_exposed: {
    plainTitle: 'A full website backup or database file is downloadable by anyone',
    whoShouldHelp: 'Your website developer and hosting provider immediately',
    whatItMeans:
      'This is an urgent data leak. A backup ZIP or SQL database file is sitting in the public website folder, meaning anyone on the internet could download customer records, passwords, and source files.',
    whatToDo:
      'Delete the backup or ".sql" file from the public website folder immediately, store backups offline or in private encrypted storage, and reset database and admin passwords right away.',
  },
  public_js_secret_exposed: {
    plainTitle: 'A private server password or secret key was found inside public website code',
    whoShouldHelp: 'Your website developer immediately',
    whatItMeans:
      'This is an urgent leak. A private backend key, database password, or admin token was placed inside public browser code where anyone viewing page source can copy it and take over backend access.',
    whatToDo:
      'Remove the private secret from frontend code immediately, keep private keys strictly on your backend server, and rotate/replace the exposed key right away.',
  },
};

export function plainUrgencyLabel(sev: Severity): string {
  switch (sev) {
    case 'Critical':
      return 'Fix right away (within 1 to 2 days)';
    case 'High':
      return 'Fix this week (high priority)';
    case 'Medium':
      return 'Fix within 30 days';
    case 'Low':
      return 'Clean up during your next regular site update';
    default:
      return 'Good to review when convenient';
  }
}

export function getPlainThreatGuidance(finding: Pick<Finding, 'ruleKey' | 'category' | 'severity' | 'title' | 'whyMatters' | 'remediation'>): PlainThreatGuidance {
  const urgencyPlain = plainUrgencyLabel(finding.severity);

  if (RULE_GUIDANCE[finding.ruleKey]) {
    return {
      ...RULE_GUIDANCE[finding.ruleKey],
      urgencyPlain,
    };
  }

  if (finding.ruleKey.startsWith('cookie_missing_flags_')) {
    const cookieName = finding.ruleKey.replace('cookie_missing_flags_', '') || 'session';
    return {
      plainTitle: `A visitor session ticket ("${cookieName}") is missing protective locks`,
      urgencyPlain,
      whoShouldHelp: 'Your website developer',
      whatItMeans:
        'Websites use small browser notes called cookies to remember visitors or keep people logged in. This cookie is missing safety locks that stop sneaky page scripts or unsecured connections from reading or misusing it.',
      whatToDo:
        `Ask your web developer to update the "${cookieName}" cookie settings so it can only travel over HTTPS (Secure), cannot be read by page scripts (HttpOnly), and stays protected against fake outside requests (SameSite).`,
    };
  }

  // Safe category fallback for any future or custom findings
  switch (finding.category) {
    case 'https_tls':
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your hosting provider or website developer',
        whatItMeans:
          'There is a weakness in how your website locks and encrypts visitor connections. If left unfixed, customers may run into browser security warnings or unprotected traffic.',
        whatToDo:
          'Ask your hosting company or web developer to review your HTTPS and SSL certificate settings and make sure every visitor connection stays fully encrypted.',
      };
    case 'security_headers':
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your website developer or hosting provider',
        whatItMeans:
          'Your website is missing a simple browser safety instruction. Without it, visitors\' web browsers have less built-in protection against tricks like fake overlays or unauthorized scripts.',
        whatToDo:
          'Share the technical fix note in this report with your web developer and ask them to turn on the missing browser safety rule.',
      };
    case 'dns_config':
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your domain or business email administrator',
        whatItMeans:
          'Your domain settings are missing protections that help stop scammers from sending fake emails using your business name.',
        whatToDo:
          'Ask the person who manages your domain name or business email to add the recommended email protection rule in your domain DNS settings.',
      };
    case 'public_exposure':
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your website developer and hosting provider',
        whatItMeans:
          'An internal file, folder list, or code blueprint was found open on the public internet where outsiders should not need to look.',
        whatToDo:
          'Ask your developer or host to remove or block public access to that file right away, and change any passwords or keys if sensitive files were visible.',
      };
    case 'cookie_security':
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your website developer',
        whatItMeans:
          'One of the small browser notes (cookies) your site gives to visitors is missing standard locks that protect user sessions.',
        whatToDo:
          'Ask your web developer to enable the standard cookie protection flags (Secure, HttpOnly, and SameSite).',
      };
    default:
      return {
        plainTitle: finding.title,
        urgencyPlain,
        whoShouldHelp: 'Your website developer or hosting provider',
        whatItMeans: finding.whyMatters,
        whatToDo: `Share this item with your website developer or hosting team and ask them to apply this fix: ${finding.remediation}`,
      };
  }
}
