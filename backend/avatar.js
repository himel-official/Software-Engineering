// Stable URL for a user's profile photo. The short version changes whenever the photo is replaced.
function avatarUrl(userId, file) {
  if (!file) return null;
  return `/api/users/${userId}/avatar?v=${String(file).slice(0, 10)}`;
}

module.exports = { avatarUrl };
