const feedList = document.getElementById("feedList");
const form = document.getElementById("postForm");
const bodyInput = document.getElementById("postBody");
const countLabel = document.getElementById("wordCount");
const message = document.getElementById("formMessage");
const words = value => value.trim() ? value.trim().split(/\s+/).length : 0;
function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }
function timeAgo(date) { const mins=Math.max(0,Math.floor((Date.now()-new Date(date))/60000)); if(mins<1)return "just now"; if(mins<60)return mins+"m ago"; if(mins<1440)return Math.floor(mins/60)+"h ago"; return Math.floor(mins/1440)+"d ago"; }
function renderPosts(posts) {
  if (!posts.length) { feedList.innerHTML='<div class="loading-card">No debates yet. Be the first to put an idea out there.</div>'; return; }
  feedList.innerHTML = posts.map(p => `<article class="post-card" data-id="${escapeHTML(p._id)}"><div class="post-meta"><span class="anon-dot">✳</span><span>Anonymous thinker · ${timeAgo(p.createdAt)}</span><span class="topic-pill">${escapeHTML(p.topic || "Open debate")}</span></div>${p.title ? `<h3>${escapeHTML(p.title)}</h3>` : ""}<div class="post-body">${escapeHTML(p.body)}</div><div class="post-actions"><button class="vote-btn" data-choice="agree">↗ Agree <span>${p.votes?.agree || 0}</span></button><button class="vote-btn" data-choice="disagree">↘ Disagree <span>${p.votes?.disagree || 0}</span></button><button class="report-btn">Report</button></div></article>`).join("");
}
async function loadFeed() {
  feedList.innerHTML='<div class="loading-card">Shuffling perspectives<span class="loading-dots">...</span></div>';
  try { const r=await fetch("/api/posts"); const d=await r.json(); if(!r.ok)throw new Error(d.error); renderPosts(d.posts); }
  catch(e) { feedList.innerHTML='<div class="loading-card">The feed could not load. Please refresh in a moment.</div>'; }
}
bodyInput.addEventListener("input",()=>{const n=words(bodyInput.value);countLabel.textContent=n+" / 500 words";countLabel.style.color=n>500?"#ff8b8b":"";});
form.addEventListener("submit",async e=>{
  e.preventDefault(); message.textContent=""; message.className="form-message";
  const body=bodyInput.value.trim();
  if(words(body)>500){message.textContent="That is over 500 words. Please trim your thought.";message.classList.add("error");return;}
  const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Publishing...";
  try {
    const r=await fetch("/api/posts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:document.getElementById("postTitle").value,topic:document.getElementById("postTopic").value,body,website:document.getElementById("website").value})});
    const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not publish.");
    form.reset();countLabel.textContent="0 / 500 words";message.textContent="Your thought is out there. Thanks for adding to the conversation.";await loadFeed();document.getElementById("feed").scrollIntoView({behavior:"smooth"});
  } catch(err){message.textContent=err.message;message.classList.add("error");}
  finally{button.disabled=false;button.textContent="Publish anonymously ↗";}
});
feedList.addEventListener("click",async e=>{
  const card=e.target.closest(".post-card");if(!card)return;const id=card.dataset.id;
  if(e.target.closest(".vote-btn")){const btn=e.target.closest(".vote-btn");btn.disabled=true;try{const r=await fetch("/api/posts/"+id+"/vote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({choice:btn.dataset.choice})});const d=await r.json();if(!r.ok)throw new Error(d.error);card.querySelector('[data-choice="agree"] span').textContent=d.votes.agree;card.querySelector('[data-choice="disagree"] span').textContent=d.votes.disagree;}catch(err){alert(err.message);}finally{btn.disabled=false;}}
  if(e.target.closest(".report-btn")){const reason=prompt("Why are you reporting this post? (e.g. harassment, spam, harmful content)");if(reason===null)return;try{const r=await fetch("/api/posts/"+id+"/report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reason})});const d=await r.json();if(!r.ok)throw new Error(d.error);alert(d.message);}catch(err){alert(err.message);}}
});
document.getElementById("refresh").addEventListener("click",loadFeed);
document.getElementById("usePrompt").addEventListener("click",()=>{document.getElementById("postTitle").value="What is something everyone accepts that you quietly question?";document.getElementById("compose").scrollIntoView({behavior:"smooth"});bodyInput.focus();});
loadFeed();
