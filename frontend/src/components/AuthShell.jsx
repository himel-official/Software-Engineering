import Icon from "./Icon";

const CONTENT = {
  login: {
    eyebrow: "Welcome back",
    icon: "shield",
    title: "Your voice, still anonymous.",
    lede: "Log in to report crimes, follow your reports and read messages from verified investigators.",
    features: [
      { icon: "message", title: "Encrypted chats", text: "Messages are encrypted at rest and cannot be edited or deleted." },
      { icon: "shieldCheck", title: "Protected sign-in", text: "Passwords are hashed and sign-in attempts are rate limited." },
      { icon: "eye", title: "You control your identity", text: "Post anonymously by default. Show your profile only when you choose." },
    ],
  },
  register: {
    eyebrow: "Privacy by design",
    icon: "shield",
    title: "Speak up without being seen.",
    lede: "Create an account to report crimes and talk with verified investigators. You decide when to show your profile.",
    features: [
      { icon: "lock", title: "Your NID is encrypted", text: "It is only used to make sure each person has one account." },
      { icon: "eye", title: "Anonymous by default", text: "Your name, email and NID are never shown. You can optionally show your username." },
      { icon: "list", title: "Admin access is logged", text: "Administrators can see account details when needed. Every look is written to a permanent log." },
    ],
  },
  investigator: {
    eyebrow: "For police officers and journalists",
    icon: "shield",
    title: "Get verified to follow up on reports.",
    lede: "An administrator checks your ID card by hand. Until then your account shows as Unverified.",
    features: [
      { icon: "upload", title: "1. Submit your details", text: "Fill in your work information and upload a photo or scan of your ID card." },
      { icon: "idCard", title: "2. An admin checks your ID", text: "Your NID and ID card are stored encrypted. Only administrators can view them." },
      { icon: "shieldCheck", title: "3. Get your Verified badge", text: "Verified investigators see exact locations and can contact reporters through encrypted chat." },
    ],
  },
};

export default function AuthShell({ variant = "login", children }) {
  const c = CONTENT[variant] || CONTENT.login;
  return (
    <div className="auth-page">
      <aside className={`auth-panel ${variant}`}>
        <div className="auth-panel-top">
          <p className="auth-eyebrow"><Icon name={c.icon} size={17} /> {c.eyebrow}</p>
          <h2>{c.title}</h2>
          <p className="auth-lede">{c.lede}</p>
        </div>
        <div className={`auth-features ${variant}`}>
          {c.features.map((f) => (
            <div className="auth-feature" key={f.title}>
              <span className="auth-feature-icon"><Icon name={f.icon} size={21} /></span>
              <div>
                <strong>{f.title}</strong>
                <p>{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </aside>
      <section className={`auth-card ${variant}`}>{children}</section>
    </div>
  );
}
