
export const departments = [
  "main",
  "registration",
  "event",
  "checkpoint"
];

// ========================================
// ADMINISTRATOR ACCESS VALIDATION
// ========================================

export const isChatAdmin = user =>
  user?.role === "admin" &&
  departments.includes(user.adminType) &&
  user.isActive !== false;

// ========================================
// MONGODB ID VALIDATION
// ========================================

export const isId = value =>
  typeof value === "string" &&
  /^[a-f0-9]{24}$/i.test(value);

// ========================================
// RECIPIENT VALIDATION
// ========================================

export const isPeer = value =>
  value === "all" || isId(value);

// ========================================
// PRIVATE CONVERSATION FILTER
// ========================================

export function conversationFilter(owner, peer) {

  if (peer === "all") {
    return {
      recipient: null
    };
  }

  return {
    $or: [
      {
        sender: owner,
        recipient: peer
      },
      {
        sender: peer,
        recipient: owner
      }
    ]
  };

}

// ========================================
// MESSAGE VALIDATION
// ========================================

export function validateMessage(body) {

  const peer = body?.peer;

  const text =
    typeof body?.text === "string"
      ? body.text.trim()
      : "";

  const clientId = body?.clientId;

  if (
    !isPeer(peer) ||
    !text ||
    text.length > 2000 ||
    typeof clientId !== "string" ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(clientId)
  ) {
    return null;
  }

  return {
    peer,
    text,
    clientId
  };

}
