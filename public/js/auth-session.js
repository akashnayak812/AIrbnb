const SESSION_ENDPOINT = "/auth/session";

export async function syncServerSession(user) {
  if (!user) {
    await clearServerSession();
    return;
  }

  const idToken = await user.getIdToken();

  const response = await fetch(SESSION_ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ idToken }),
  });

  if (!response.ok) {
    throw new Error("Unable to sync session");
  }
}

export async function clearServerSession() {
  await fetch(SESSION_ENDPOINT, {
    method: "DELETE",
    credentials: "same-origin",
  }).catch(() => {});
}