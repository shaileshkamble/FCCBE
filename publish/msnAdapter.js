// publish/msnAdapter.js
module.exports = {
  async publishToMSN(article) {
    // This is a stub. Replace with real API/SFTP logic as needed.
    // Simulate failure if title contains special token:
    if ((article.title || '').includes('FAIL_PUBLISH')) {
      return { ok: false, error: 'Simulated remote error from MSN' };
    }
    const feedId = 'msn-' + Math.floor(Math.random() * 900000 + 100000);
    return { ok: true, feedId, remoteUrl: `https://msn.example/articles/${feedId}` };
  }
};
