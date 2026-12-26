const feedList = document.getElementById("feedList");
const form = document.getElementById("postForm");
const bodyInput = document.getElementById("postBody");
const countLabel = document.getElementById("wordCount");
const message = document.getElementById("formMessage");
const words = value => value.trim() ? value.trim().split(/\s+/).length : 0;\nlet feedPosts = [];
function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }
function timeAgo(date) { const mins=Math.max(0,Math.floor((Date.now()-new Date(date))/60000)); if(mins<1)return "just now"; if(mins<60)return mins+"m ago"; if(mins<1440)return Math.floor(mins/60)+"h ago"; return Math.floor(mins/1440)+"d ago"; }
function renderPosts(posts) {
  feedPosts = posts;
  if (!posts.length) { feedList.innerHTML='<div class="loading-card">Nothing here just yet. Be the first to share something.</div>'; return; }
  feedList.innerHTML = posts.map(p => `<article class="post-card" data-id="${escapeHTML(p._id)}"><div class="post-meta"><span class="anon-dot" aria-hidden="true">a.</span><span>Someone, somewhere · ${timeAgo(p.createdAt)}</span></div><div class="post-body">${escapeHTML(p.body)}</div><div class="post-actions"><button class="vote-btn" data-choice="agree" ${p.myVote ? "disabled" : ""}><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="/icons.svg#message-circle"></use></svg>Agree <span>${p.votes?.agree || 0}</span></button><button class="vote-btn" data-choice="disagree" ${p.myVote ? "disabled" : ""}><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="/icons.svg#heart-handshake"></use></svg>Disagree <span>${p.votes?.disagree || 0}</span></button><button class="report-btn"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="/icons.svg#flag"></use></svg>Report</button>${p.myVote ? '<span class="vote-status">You voted</span>' : ""}</div></article>`).join("");
}
async function loadFeed() {
  feedList.innerHTML='<div class="loading-card">Shuffling perspectives<span class="loading-dots">...</span></div>';
  try { const r=await fetch("/api/posts?limit=3"); const d=await r.json(); if(!r.ok)throw new Error(d.error); renderPosts(d.posts); }
  catch(e) { feedList.innerHTML='<div class="loading-card">The feed could not load. Please refresh in a moment.</div>'; }
}
bodyInput.addEventListener("input",()=>{const n=words(bodyInput.value);countLabel.textContent=n+" / 500 words";countLabel.style.color=n>500?"#ff8b8b":"";});
form.addEventListener("submit",async e=>{
  e.preventDefault(); message.textContent=""; message.className="form-message";
  const body=bodyInput.value.trim();
  if(words(body)>500){message.textContent="That is over 500 words. Please trim your thought.";message.classList.add("error");return;}
  const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Publishing...";
  try {
    const r=await fetch("/api/posts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({body,website:document.getElementById("website").value})});
    const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not publish.");
    form.reset();countLabel.textContent="0 / 500 words";message.textContent="Your thought is out there. Thanks for adding to the conversation.";renderPosts([{...d.post,myVote:null},...feedPosts].slice(0,3));document.getElementById("feed").scrollIntoView({behavior:"smooth"});
  } catch(err){message.textContent=err.message;message.classList.add("error");}
  finally{button.disabled=false;button.innerHTML="Share it ↗";}
});
feedList.addEventListener("click",async e=>{
  const card=e.target.closest(".post-card");if(!card)return;const id=card.dataset.id;
  if(e.target.closest(".vote-btn")){const btn=e.target.closest(".vote-btn"),buttons=card.querySelectorAll(".vote-btn");buttons.forEach(b=>b.disabled=true);try{const r=await fetch("/api/posts/"+id+"/vote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({choice:btn.dataset.choice})});const d=await r.json();const post=feedPosts.find(p=>p._id===id);if(!r.ok){if(r.status===409&&post){post.myVote=d.myVote||"voted";post.votes=d.votes||post.votes;renderPosts(feedPosts);return;}throw new Error(d.error);}if(post){post.votes=d.votes;post.myVote=d.myVote;}renderPosts(feedPosts);}catch(err){alert(err.message);buttons.forEach(b=>b.disabled=false);}}
  if(e.target.closest(".report-btn")){const reason=prompt("Why are you reporting this post? (e.g. harassment, spam, harmful content)");if(reason===null)return;try{const r=await fetch("/api/posts/"+id+"/report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reason})});const d=await r.json();if(!r.ok)throw new Error(d.error);alert(d.message);}catch(err){alert(err.message);}}
});

document.getElementById("usePrompt").addEventListener("click",()=>{bodyInput.value="";document.getElementById("compose").scrollIntoView({behavior:"smooth"});bodyInput.focus();});
loadFeed();
