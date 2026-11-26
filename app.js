import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://swtbaokvntqqrqahnuyq.supabase.co";
const SUPABASE_KEY = "sb_publishable_Y6GNok2VSuWMbIR9MoIaiw_Ns14N5zZ";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = "orbitly-videos";
let currentUser = null;

const $ = (id) => document.getElementById(id);
const status = (message, kind = "") => {
  const el = $("notice");
  el.textContent = message;
  el.className = "notice " + kind;
};
const safe = (value = "") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const usernameFrom = (email, id) => {
  const base = (email || "creator").split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 16) || "creator";
  return base + "_" + id.replace(/-/g, "").slice(0, 5);
};

async function ensureProfile(user) {
  const { data: found, error: readError } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (readError) throw readError;
  if (!found) {
    const username = usernameFrom(user.email, user.id);
    const { error } = await supabase.from("profiles").insert({
      id: user.id, username, display_name: user.user_metadata?.display_name || username
    });
    if (error) throw error;
  }
}

function showApp(user) {
  currentUser = user;
  $("auth-panel").hidden = true;
  $("app-panel").hidden = false;
  $("account-label").textContent = user.email || "Signed in";
  $("upload-panel").hidden = false;
  loadFeed();
}
function showAuth() {
  currentUser = null;
  $("auth-panel").hidden = false;
  $("app-panel").hidden = true;
}

$("auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const mode = $("auth-mode").value;
  $("auth-submit").disabled = true;
  status(mode === "signup" ? "Creating your account…" : "Signing in…");
  try {
    const result = mode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    if (!result.data.session) {
      status("Check your email to confirm your account, then return here to sign in.", "success");
      return;
    }
    await ensureProfile(result.data.user);
    showApp(result.data.user);
    status("You're signed in. Welcome to Orbitly.", "success");
  } catch (error) {
    status(error.message || "Authentication failed.", "error");
  } finally {
    $("auth-submit").disabled = false;
  }
});

$("auth-switch").addEventListener("click", () => {
  const signup = $("auth-mode").value !== "signup";
  $("auth-mode").value = signup ? "signup" : "login";
  $("auth-submit").textContent = signup ? "Create account" : "Sign in";
  $("auth-switch").textContent = signup ? "Already have an account? Sign in" : "New to Orbitly? Create an account";
  $("auth-title").textContent = signup ? "Join Orbitly" : "Welcome back";
});

$("signout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  showAuth();
  status("You have signed out.");
});

async function loadFeed() {
  const feed = $("feed");
  feed.innerHTML = '<div class="empty">Loading videos…</div>';
  const { data, error } = await supabase.from("videos")
    .select("id,user_id,title,description,video_path,created_at")
    .eq("status", "published").eq("visibility", "public")
    .order("created_at", { ascending: false }).limit(30);
  if (error) {
    feed.innerHTML = '<div class="empty">Could not load the feed: ' + safe(error.message) + '</div>';
    return;
  }
  if (!data?.length) {
    feed.innerHTML = '<div class="empty"><strong>Your feed starts here.</strong><br>Be the first to share a video with the Orbitly community.</div>';
    return;
  }
  const ids = data.map(v => v.id);
  const userIds = [...new Set(data.map(v => v.user_id))];
  const [likesResult, commentsResult, profilesResult, followsResult] = await Promise.all([
    supabase.from("video_likes").select("video_id,user_id").in("video_id", ids),
    supabase.from("comments").select("id,video_id,user_id,body,created_at").in("video_id", ids).order("created_at", { ascending: false }).limit(90),
    supabase.from("profiles").select("id,username,display_name").in("id", userIds),
    supabase.from("follows").select("follower_id,following_id").in("following_id", userIds)
  ]);
  const likes = likesResult.data || [];
  const comments = commentsResult.data || [];
  const follows = followsResult.data || [];
  const profiles = new Map((profilesResult.data || []).map(p => [p.id, p]));
  const cards = await Promise.all(data.map(async video => {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(video.video_path, 3600);
    const videoLikes = likes.filter(l => l.video_id === video.id);
    const videoComments = comments.filter(c => c.video_id === video.id).slice(0, 3);
    const owner = profiles.get(video.user_id);
    return { ...video, url: signed?.signedUrl, likeCount: videoLikes.length,
      liked: videoLikes.some(l => l.user_id === currentUser?.id),
      isFollowing: follows.some(f => f.follower_id === currentUser?.id && f.following_id === video.user_id),
      followerCount: follows.filter(f => f.following_id === video.user_id).length,
      creator: owner?.display_name || owner?.username || "Orbitly creator",
      comments: videoComments };
  }));
  feed.innerHTML = cards.map(video => `
    <article class="video-card" data-video-id="${safe(video.id)}">
      ${video.url ? `<video controls playsinline preload="metadata" src="${safe(video.url)}"></video>` : '<div class="video-unavailable">Video preview unavailable</div>'}
      <div class="video-copy">
        <div class="creator-line"><div class="creator-name">@${safe(video.creator)}</div>${video.user_id !== currentUser?.id ? `<button class="follow-btn ${video.isFollowing ? "following" : ""}" data-action="follow" data-user-id="${safe(video.user_id)}">${video.isFollowing ? "Following" : "Follow"}</button>` : '<span class="you-label">Your video</span>'}</div><div class="follower-total">${video.followerCount} followers</div>
        <h3>${safe(video.title || "Untitled video")}</h3>
        <p>${safe(video.description || "")}</p>
        <small>Shared ${new Date(video.created_at).toLocaleDateString()}</small>
        <div class="engagement-row">
          <button class="engage-btn like-btn ${video.liked ? "is-liked" : ""}" data-action="like" aria-pressed="${video.liked}">♥ <span>${video.likeCount}</span> Likes</button>
          <span class="comment-count">▤ ${comments.filter(c => c.video_id === video.id).length} Comments</span>
        </div>
        <div class="comment-list">
          ${video.comments.map(c => `<p class="comment"><strong>${safe(profiles.get(c.user_id)?.username || "Creator")}</strong> ${safe(c.body)}</p>`).join("")}
        </div>
        <form class="comment-form" data-video-id="${safe(video.id)}">
          <input name="comment" maxlength="2000" placeholder="Write a comment…" required aria-label="Write a comment">
          <button class="btn secondary" type="submit">Post</button>
        </form>
      </div>
    </article>`).join("");
}

$("refresh-feed").addEventListener("click", loadFeed);

$("feed").addEventListener("click", async (event) => {
  const followButton = event.target.closest('[data-action="follow"]');
  if (followButton) {
    if (!currentUser) return status("Sign in to follow creators.", "error");
    const targetId = followButton.dataset.userId;
    if (!targetId || targetId === currentUser.id) return;
    followButton.disabled = true;
    try {
      const { data: existing, error: lookupError } = await supabase.from("follows")
        .select("follower_id").eq("follower_id", currentUser.id).eq("following_id", targetId).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const { error } = await supabase.from("follows").delete()
          .eq("follower_id", currentUser.id).eq("following_id", targetId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("follows").insert({ follower_id: currentUser.id, following_id: targetId });
        if (error) throw error;
      }
      await loadFeed();
    } catch (error) {
      status(error.message || "Could not update your follow.", "error");
    } finally {
      followButton.disabled = false;
    }
    return;
  }
  const button = event.target.closest('[data-action="like"]');
  if (!button) return;
  if (!currentUser) return status("Sign in to like videos.", "error");
  const card = button.closest("[data-video-id]");
  const videoId = card?.dataset.videoId;
  if (!videoId) return;
  button.disabled = true;
  try {
    const { data: existing, error: lookupError } = await supabase.from("video_likes")
      .select("video_id").eq("video_id", videoId).eq("user_id", currentUser.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) {
      const { error } = await supabase.from("video_likes").delete()
        .eq("video_id", videoId).eq("user_id", currentUser.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("video_likes").insert({ video_id: videoId, user_id: currentUser.id });
      if (error) throw error;
    }
    await loadFeed();
  } catch (error) {
    status(error.message || "Could not update your like.", "error");
  } finally {
    button.disabled = false;
  }
});

$("feed").addEventListener("submit", async (event) => {
  const form = event.target.closest(".comment-form");
  if (!form) return;
  event.preventDefault();
  if (!currentUser) return status("Sign in to comment.", "error");
  const body = new FormData(form).get("comment")?.toString().trim();
  if (!body) return;
  const submit = form.querySelector("button");
  submit.disabled = true;
  try {
    const { error } = await supabase.from("comments").insert({
      video_id: form.dataset.videoId, user_id: currentUser.id, body
    });
    if (error) throw error;
    await loadFeed();
    status("Comment posted.", "success");
  } catch (error) {
    status(error.message || "Could not post your comment.", "error");
  } finally {
    submit.disabled = false;
  }
});


$("upload-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return status("Sign in before uploading.", "error");
  const file = $("video-file").files[0];
  if (!file) return status("Choose a video from your phone gallery first.", "error");
  const allowed = ["video/mp4", "video/webm", "video/quicktime"];
  if (!allowed.includes(file.type)) return status("Choose an MP4, WebM or MOV video.", "error");
  if (file.size > 50 * 1024 * 1024) return status("This video is over the current 50 MB upload limit.", "error");
  const title = $("video-title").value.trim() || file.name.replace(/\.[^.]+$/, "");
  const description = $("video-description").value.trim();
  const ext = file.name.split(".").pop().toLowerCase();
  const path = currentUser.id + "/" + crypto.randomUUID() + "." + ext;
  $("upload-submit").disabled = true;
  status("Uploading your video… Keep this page open.");
  try {
    const { data: row, error: insertError } = await supabase.from("videos").insert({
      user_id: currentUser.id, title, description, video_kind: "short",
      visibility: "public", status: "draft", mime_type: file.type, file_size_bytes: file.size
    }).select("id").single();
    if (insertError) throw insertError;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: file.type, upsert: false
    });
    if (uploadError) {
      await supabase.from("videos").delete().eq("id", row.id);
      throw uploadError;
    }
    const { error: updateError } = await supabase.from("videos").update({
      video_path: path, status: "published"
    }).eq("id", row.id).eq("user_id", currentUser.id);
    if (updateError) throw updateError;
    $("upload-form").reset();
    status("Video published to Orbitly.", "success");
    await loadFeed();
  } catch (error) {
    status(error.message || "Upload failed. Please try again.", "error");
  } finally {
    $("upload-submit").disabled = false;
  }
});

(async function init() {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) {
    try {
      await ensureProfile(data.session.user);
      showApp(data.session.user);
    } catch (error) {
      status(error.message || "Could not load your profile.", "error");
      showAuth();
    }
  } else showAuth();
})();
