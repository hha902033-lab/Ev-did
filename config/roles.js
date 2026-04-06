// Living Room HQ — Role Hierarchy & Permissions
// Hardcoded per spec — NOT configurable by users

const ROLES = [
  { name: 'Host', level: 13, permLevel: 'L10 - Full System Control', color: '#fde68a' },
  { name: 'Community Director', level: 12, permLevel: 'L10 - Full System Control', color: '#fde68a' },
  { name: 'Community Manager', level: 11, permLevel: 'L9 - Senior Management', color: '#f9a8d4' },
  { name: 'Community Advisor', level: 10, permLevel: 'L8 - Advisor Authority', color: '#67e8f9' },
  { name: 'Head Administrator', level: 9, permLevel: 'L8 - Administrative Oversight', color: '#c4b5fd' },
  { name: 'Senior Administrator', level: 8, permLevel: 'L7 - Department Leadership', color: '#a78bfa' },
  { name: 'Junior Administrator', level: 7, permLevel: 'L6 - Senior Staff', color: '#818cf8' },
  { name: 'Intern Administrator', level: 6, permLevel: 'L5.5 - Admin Training', color: '#7dd3fc' },
  { name: 'Lead Staff', level: 5, permLevel: 'L6.25 - Senior Staff Leadership', color: '#6ee7b7' },
  { name: 'Senior Staff', level: 4, permLevel: 'L5 - Senior Staff', color: '#86efac' },
  { name: 'Junior Staff', level: 3, permLevel: 'L4 - Staff', color: '#a7f3d0' },
  { name: 'Staff Intern', level: 2, permLevel: 'L3 - Intern', color: '#bef264' },
  { name: 'Trial Staff', level: 1, permLevel: 'L2 - Trial Staff', color: '#d4d0e0' },
  { name: 'Member', level: 0, permLevel: 'L0 - View Only', color: '#5a5574' }
];

// Permission matrix: key = permission name, value = minimum level required
const PERMISSIONS = {
  'Warn':               2,  // Staff Intern+
  'Mute':               2,
  'Kick':               3,  // Junior Staff+
  'Ban':                4,  // Senior Staff+
  'Unban':              6,  // Intern Administrator+
  'Tickets':            2,
  'View Logs':          1,  // Trial Staff+
  'Manage Staff':       8,  // Senior Administrator+
  'Create Rooms':       9,  // Head Administrator+
  'Approve LOA':        7,  // Junior Administrator+
  'Set Roles':          11, // Community Manager+
  'Post Announcements': 7,  // Junior Administrator+
  'Edit Handbook':      9,  // Head Administrator+
  'View Analytics':     8,  // Senior Administrator+
  'Manage Settings':    11, // Community Manager+
  'Manage Cases':       6,  // Intern Administrator+
  'Issue Strikes':      7,  // Junior Administrator+
  'View Staff Details': 2   // Staff Intern+
};

function getRoleByName(name) {
  return ROLES.find(r => r.name === name) || ROLES[ROLES.length - 1];
}

function getRoleLevel(roleName) {
  const role = getRoleByName(roleName);
  return role ? role.level : 0;
}

function hasPermission(userRole, permission) {
  const level = getRoleLevel(userRole);
  const required = PERMISSIONS[permission];
  if (required === undefined) return false;
  return level >= required;
}

function canViewStaff(viewerRole, targetRole) {
  return getRoleLevel(viewerRole) >= getRoleLevel(targetRole);
}

function isAdmin(roleName) {
  return getRoleLevel(roleName) >= 7;
}

function isHost(roleName) {
  return roleName === 'Host';
}

function isHostOrCD(roleName) {
  return getRoleLevel(roleName) >= 12;
}

module.exports = {
  ROLES,
  PERMISSIONS,
  getRoleByName,
  getRoleLevel,
  hasPermission,
  canViewStaff,
  isAdmin,
  isHost,
  isHostOrCD
};
