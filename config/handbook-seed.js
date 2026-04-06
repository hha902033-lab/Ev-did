// Living Room HQ — Handbook Pre-Seed Content

const HANDBOOK_SECTIONS = [
  {
    section_number: 1,
    title: 'Introduction',
    icon: '👋',
    subsections: [
      { id: '1.1', title: 'Welcome to The Living Room', content: 'Welcome to The Living Room — an LGBTQ+ Discord community created and run by Jack & AJ, a queer creator couple. This community is built to be the safest, most welcoming LGBTQ+ space on Discord. We are a cozy, fun, and inclusive environment where everyone can be themselves.' },
      { id: '1.2', title: 'Our Mission', content: 'Our mission is to maintain the safest, most welcoming LGBTQ+ community on Discord. Every decision we make centers on the safety and comfort of our members, especially minors and vulnerable individuals.' },
      { id: '1.3', title: 'Core Values', content: '1. Safety First — The safety of our members is non-negotiable. Minors are especially protected.\n2. Inclusivity Always — Every identity is valid and welcome here.\n3. Clean Energy Culture — Positivity over toxicity, always.\n4. Professionalism When Required — We know when to be serious.\n5. Zero Weird Vibes — Trust your gut. If something feels off, act on it.\n6. Representation with Pride — We represent Jack & AJ and the LGBTQ+ community with pride and integrity.' },
      { id: '1.4', title: 'Staff Culture', content: 'Our staff culture is cozy, safe, fun, inclusive, and semi-toxic (in a controlled, humorous way). We can joke around and be ourselves, but we know when duty calls. Staff represent Jack & AJ professionally at all times when engaging with members.' }
    ]
  },
  {
    section_number: 2,
    title: 'Staff Structure',
    icon: '🏛️',
    subsections: [
      { id: '2.1', title: 'Role Hierarchy', content: 'The Living Room staff hierarchy runs from Community Director at the top to Trial Staff at entry level:\n\n• Host (Level 13) — Full system control, final authority\n• Community Director (Level 12) — Full system control\n• Community Manager (Level 11) — Senior management\n• Community Advisor (Level 10) — Advisory authority\n• Head Administrator (Level 9) — Administrative oversight\n• Senior Administrator (Level 8) — Department leadership\n• Junior Administrator (Level 7) — Senior staff duties\n• Intern Administrator (Level 6) — Admin training\n• Lead Staff (Level 5) — Senior staff leadership\n• Senior Staff (Level 4) — Senior staff\n• Junior Staff (Level 3) — Standard staff\n• Staff Intern (Level 2) — Intern duties\n• Trial Staff (Level 1) — Observation & learning' },
      { id: '2.2', title: 'Authority Levels', content: 'Each rank has specific moderation powers:\n\n• Warn/Mute: Staff Intern and above\n• Kick: Junior Staff and above\n• Ban: Senior Staff and above\n• Unban: Intern Administrator and above\n\nNever use powers above your rank. Always escalate when unsure.' },
      { id: '2.3', title: 'Escalation Ladder', content: 'Never skip levels unless it\'s an emergency:\n1. Try to handle it yourself if within your authority\n2. Escalate to the next rank above you\n3. If they\'re unavailable, go one more level up\n4. In emergencies (safety threats, CSAM, etc.), contact ANY available admin immediately' }
    ]
  },
  {
    section_number: 3,
    title: 'Staff Expectations',
    icon: '⭐',
    subsections: [
      { id: '3.1', title: 'Behavior Standards', content: 'Staff must maintain a professional-but-welcoming moderation style. Be approachable, be fair, and be consistent. Members should feel safe coming to you with concerns.' },
      { id: '3.2', title: 'Activity Requirements', content: 'All staff must remain active. The 7-day inactivity rule applies to everyone equally — if you have no Discord messages and no site login for 7 consecutive days without an approved LOA, you will be flagged as inactive.' },
      { id: '3.3', title: 'LGBTQ+ Community Standards', content: 'This is an LGBTQ+ safe space. All staff must:\n• Respect all gender identities and pronouns\n• Never tolerate homophobia, transphobia, or any form of queerphobia\n• Be educated on LGBTQ+ terminology and issues\n• Create a welcoming environment for all identities\n• Use inclusive language at all times' },
      { id: '3.4', title: 'Semi-Toxic Environment Rules', content: 'We allow semi-toxic humor among staff and members — playful roasting, banter, and jokes are fine. BUT:\n• Never target someone\'s identity, trauma, or insecurities\n• If someone says stop, STOP immediately\n• Know the difference between banter and bullying\n• Never be toxic toward minors\n• Switch to professional mode instantly when needed' }
    ]
  },
  {
    section_number: 4,
    title: 'Moderation Policies',
    icon: '⚖️',
    subsections: [
      { id: '4.1', title: 'Warning-Heavy Approach', content: 'We believe in warnings first. Most first offenses should receive a warning unless they fall under zero-tolerance policies. Give people a chance to learn and correct their behavior.' },
      { id: '4.2', title: 'Second Chances', content: 'Everyone deserves a second chance — except for zero-tolerance violations. After a warning, guide the member on what they did wrong and what\'s expected going forward.' },
      { id: '4.3', title: 'Punishment Escalation', content: 'Standard escalation path:\n1. Verbal warning (in chat)\n2. Formal warning (,warn command)\n3. Mute (for repeated offenses or disruption)\n4. Kick (for persistent issues)\n5. Ban (last resort — Senior Staff+ only)\n\nSkip steps for severe violations. Use judgment.' },
      { id: '4.4', title: 'Minor Protection', content: 'Minors receive EXTRA protection in this server:\n• No sexual content directed at or involving minors — EVER\n• No dating/flirting with minors by adults\n• Any suspicious behavior toward minors = immediate escalation to admin\n• When in doubt, protect the minor first, ask questions later' }
    ]
  },
  {
    section_number: 5,
    title: 'Zero-Tolerance & Safety',
    icon: '🛡️',
    subsections: [
      { id: '5.1', title: 'Instant Ban Offenses', content: 'The following result in an IMMEDIATE ban — no warnings, no second chances:\n• CSAM (child sexual abuse material) — report to Discord Trust & Safety immediately\n• Doxxing (sharing personal information without consent)\n• IRL threats (threats of real-world violence)\n• Predatory behavior toward minors\n• Severe hate speech targeting protected groups' },
      { id: '5.2', title: 'Grooming & Minor Safety', content: 'If you suspect grooming behavior:\n1. Document EVERYTHING (screenshots, timestamps)\n2. Do NOT confront the suspect\n3. Immediately notify the highest-ranking admin available\n4. If CSAM is involved, report to Discord AND local authorities\n5. Protect the minor — remove them from the situation if possible' },
      { id: '5.3', title: 'Crisis Response', content: 'If a member expresses suicidal thoughts or self-harm:\n1. Take it seriously — ALWAYS\n2. Be supportive and listen\n3. Provide resources:\n   • 988 Suicide & Crisis Lifeline (US): Call or text 988\n   • Crisis Text Line: Text HOME to 741741\n   • Trevor Project (LGBTQ+): 1-866-488-7386\n4. Notify an admin immediately\n5. Do NOT leave the person alone if possible\n6. Never promise confidentiality if safety is at risk' },
      { id: '5.4', title: '4-Level Escalation System', content: 'Level 1 — Minor: Verbal warning, note in logs\nLevel 2 — Moderate: Formal warning, possible mute\nLevel 3 — Major: Mute/kick, admin review required\nLevel 4 — Critical: Immediate ban, full documentation, notify leadership' }
    ]
  },
  {
    section_number: 6,
    title: 'Moderation Tools',
    icon: '🔧',
    subsections: [
      { id: '6.1', title: 'Bot Commands', content: 'The server uses Bleed bot (prefix: ,) for moderation:\n• ,warn @user [reason] — Issue a warning\n• ,mute @user [duration] [reason] — Mute a user\n• ,kick @user [reason] — Kick a user\n• ,ban @user [reason] — Ban a user\n• ,unban [user ID] [reason] — Unban a user\n• ,timeout @user [duration] [reason] — Timeout a user\n• ,history @user — View user\'s moderation history\n\nALL commands are automatically logged to Living Room HQ.' },
      { id: '6.2', title: 'Evidence Requirements', content: 'All mod actions should include evidence:\n• Screenshots of the violation\n• Message links when possible\n• Context (what happened before/after)\n• NEVER rely on hearsay alone\n• Evidence can be added after the fact on the HQ site' },
      { id: '6.3', title: 'DM Safety Rules', content: 'When DMing members about moderation:\n• Always be professional\n• Explain what they did wrong\n• Reference the specific rule\n• Never threaten or intimidate\n• Don\'t engage in arguments — state the facts and disengage\n• Screenshot DM conversations for records' }
    ]
  },
  {
    section_number: 7,
    title: 'HR & Performance',
    icon: '📋',
    subsections: [
      { id: '7.1', title: '7-Day Inactivity Rule', content: 'If a staff member has no Discord messages AND no site login for 7 consecutive days without an approved LOA, they are flagged as inactive. The system tracks this automatically.' },
      { id: '7.2', title: '3-Strike System', content: 'Staff members receive strikes for violations:\n• Strike 1: Warning + documented\n• Strike 2: Final warning + mandatory meeting with admin\n• Strike 3: Removal from staff\n\nStrikes can have configurable expiry dates or be permanent. Admins issue strikes manually from the HQ site.' },
      { id: '7.3', title: 'Violation Types', content: '• Minor: Late to shifts, small attitude issues → Verbal warning\n• Moderate: Inactivity, repeated minor issues → Formal warning/strike\n• Major: Power abuse, serious misconduct → Strike + possible demotion\n• Instant Removal: Severe abuse, leaking info, safety violations' },
      { id: '7.4', title: 'Leave of Absence (LOA)', content: 'Need time away? Submit an LOA request through Living Room HQ:\n1. Go to /loa and fill out the request form\n2. Include your reason, start date, and end date\n3. An admin (Junior Admin+) will approve or deny\n4. If approved, the bot automatically adds the "On Leave" role\n5. You\'ll get a reminder when your LOA is about to expire\n6. The bot removes the role when your LOA ends' }
    ]
  },
  {
    section_number: 8,
    title: 'Promotions & Growth',
    icon: '📈',
    subsections: [
      { id: '8.1', title: 'General Requirements', content: 'All promotions require:\n• Consistent activity and engagement\n• Demonstrated competence at current rank\n• Positive attitude and teamwork\n• No active strikes\n• Approval from appropriate authority' },
      { id: '8.2', title: 'Staff Promotion Ladder', content: '• Trial Staff → Staff Intern: Show basic understanding, consistent activity (2+ weeks)\n• Staff Intern → Junior Staff: Handle basic moderation, positive feedback (3+ weeks)\n• Junior Staff → Senior Staff: Independent moderation, leadership qualities (4+ weeks)\n• Senior Staff → Lead Staff: Mentoring others, excellent judgment (6+ weeks)' },
      { id: '8.3', title: 'Admin Promotion Ladder', content: '• Lead Staff → Intern Administrator: Admin training completion, leadership demonstration\n• Intern Admin → Junior Administrator: Proven admin capabilities, policy knowledge\n• Junior Admin → Senior Administrator: Department leadership, consistent excellence\n• Senior Admin → Head Administrator: Exceptional service, strategic thinking\n\nCommunity Manager, Advisor, Director — appointed by Host only.' },
      { id: '8.4', title: 'Who Approves Promotions', content: '• Trial → Lead Staff: Approved by Junior Administrator+\n• Lead → Junior Admin: Approved by Head Administrator+\n• Junior Admin → Senior Admin: Approved by Community Manager+\n• Senior Admin+: Approved by Host/Community Director only' }
    ]
  },
  {
    section_number: 9,
    title: 'Jack & AJ Integration',
    icon: '💜',
    subsections: [
      { id: '9.1', title: 'Understanding the Brand', content: 'Jack & AJ\'s Living Room is an extension of their brand — welcoming, safe, fun, and queer-affirming. Everything we do reflects on them. Be professional, be kind, and represent the community with pride.' },
      { id: '9.2', title: 'Parasocial Behavior', content: 'Handle parasocial behavior with care:\n• Members who are overly attached to Jack & AJ should be gently redirected\n• Don\'t share personal info about the creators\n• Set boundaries kindly but firmly\n• Escalate to admin if behavior becomes concerning' },
      { id: '9.3', title: 'Creator Mention Rules', content: 'Don\'t ping Jack or AJ for minor issues — they have designated points of contact. Only tag them for genuine emergencies or when specifically instructed.' }
    ]
  },
  {
    section_number: 10,
    title: 'Staff Culture',
    icon: '🌈',
    subsections: [
      { id: '10.1', title: 'Be Yourself', content: 'Be yourself until duties call. You\'re part of this team because of who you are. Don\'t feel like you need to put on a persona — just be genuine, be kind, and switch to professional mode when the situation demands it.' },
      { id: '10.2', title: 'Fun vs Professionalism', content: 'We balance fun and professionalism:\n• Staff channels: Be yourself, joke around, have fun\n• Public channels: Professional when moderating, friendly always\n• Situations: Read the room. If something serious is happening, be serious.' },
      { id: '10.3', title: 'LGBTQ+ Affirming Environment', content: 'This community exists FOR the LGBTQ+ community. Every staff member must:\n• Use correct pronouns — always\n• Respect all identities without question\n• Shut down any form of discrimination immediately\n• Educate yourself on issues affecting the community\n• Be an ally in action, not just words' }
    ]
  },
  {
    section_number: 11,
    title: 'Appendix',
    icon: '📎',
    subsections: [
      { id: '11.1', title: 'Communication Scripts', content: '**Warning Script:**\n"Hey [name], I\'ve noticed [behavior]. This goes against our [rule]. Please [expected behavior] going forward. This is a formal warning."\n\n**Mute Script:**\n"[Name], you\'ve been muted for [duration] due to [reason]. Please review our rules in [channel]. You can appeal by opening a ticket."\n\n**Safety Concern Script:**\n"Hey, I noticed you might be going through something difficult. I want you to know we care about you. If you need to talk, here are some resources: [provide relevant hotlines]"' },
      { id: '11.2', title: 'Crisis Resources', content: '**United States:**\n• 988 Suicide & Crisis Lifeline: Call/text 988\n• Crisis Text Line: Text HOME to 741741\n\n**LGBTQ+ Specific:**\n• Trevor Project: 1-866-488-7386 (call), text START to 678-678\n• Trans Lifeline: 877-565-8860\n\n**Canada:**\n• Crisis Services Canada: 1-833-456-4566\n\n**Australia:**\n• Lifeline: 13 11 14\n• QLife (LGBTQ+): 1800 184 527\n\n**International:**\n• befrienders.org/need-to-talk' },
      { id: '11.3', title: 'Quick Reference', content: 'Common situations and what to do:\n• Spam → Mute + warn\n• Slurs → Warn (first) or ban (repeated/targeted)\n• NSFW content → Delete + warn (mute if in minor-accessible channel)\n• Threats → Screenshot + escalate to admin immediately\n• Self-harm mention → Be supportive + provide resources + notify admin\n• Suspected grooming → Document + DO NOT confront + notify admin ASAP' }
    ]
  },
  {
    section_number: 12,
    title: 'Daily Operations',
    icon: '📅',
    subsections: [
      { id: '12.1', title: 'Daily Checklists', content: 'Each rank has specific daily tasks tracked through the Living Room HQ dashboard. Complete your checklist every day to maintain good standing. Task completion percentage is tracked and visible on your profile.' },
      { id: '12.2', title: 'Weekly Tasks', content: 'Weekly responsibilities include:\n• Review your moderation actions from the past week\n• Check for any pending tickets or LOA requests (admins)\n• Participate in staff discussions and feedback\n• Update your availability if it changes' },
      { id: '12.3', title: 'Emergency Procedures', content: 'In an emergency (raid, severe safety threat, etc.):\n1. Mute/ban immediate threats\n2. Alert all available admins\n3. Document everything\n4. If it involves a minor in danger, contact local authorities\n5. Post in admin chat with a full summary ASAP\n6. Do NOT engage with raiders — mute/ban and move on' }
    ]
  }
];

module.exports = HANDBOOK_SECTIONS;
