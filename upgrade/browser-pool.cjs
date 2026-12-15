// Share one launch across simultaneous menu reads. A failed launch must
// never prevent the directory, operator feeds or public links from loading.
function browserPool(launch) {
  let opening,
    stopped = false;
  async function get() {
    if (stopped) throw Error("Helper closed");
    if (!opening) {
      const task = Promise.resolve().then(launch);
      opening = task;
      function reset() {
        if (opening === task) opening = null;
      }
      task.then((b) => b.once("disconnected", reset), reset);
    }
    const b = await opening;
    if (!b.isConnected()) {
      opening = null;
      throw Error("Browser disconnected");
    }
    return b;
  }
  async function close() {
    stopped = true;
    if (opening) await opening.then((b) => b.close()).catch(() => {});
  }
  return { get, close };
}
module.exports = browserPool;
