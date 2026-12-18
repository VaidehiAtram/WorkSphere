import { useEffect, useState } from "react";
import { organizationApi } from "../auth/organizationApi.js";
import useAuth from "../auth/useAuth.js";

const MyProfilePage = () => {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: "", email: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    organizationApi.users.getSelf()
      .then(({ user }) => {
        if (active) {
          setProfile(user);
          setForm({ name: user.name, email: user.email });
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
    setSuccess("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (form.name.trim().length < 2 || !form.email.includes("@")) {
      setError("Enter a valid name and work email.");
      return;
    }
    const changes = {};
    if (form.name.trim() !== profile.name) changes.name = form.name.trim();
    if (form.email.trim().toLowerCase() !== profile.email) {
      changes.email = form.email.trim().toLowerCase();
    }
    if (!Object.keys(changes).length) {
      setSuccess("No profile changes to save.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const { user } = await organizationApi.users.updateSelf(changes);
      setProfile(user);
      setForm({ name: user.name, email: user.email });
      setSuccess("Profile updated.");
      await refreshUser();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="dashboard-content"><p className="state-message" role="status">Loading profile…</p></div>;
  }
  if (error && !profile) {
    return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  }
  if (!profile) return null;

  return (
    <div className="dashboard-content">
      <p className="eyebrow">MY ACCOUNT</p>
      <h1>My profile</h1>
      <p className="dashboard-description">
        Update your permitted profile information. Role and department assignments are managed by an administrator.
      </p>
      <div className="detail-grid profile-grid">
        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">PROFILE</p><h2>Personal details</h2></div>
          </div>
          <form className="stacked-form" onSubmit={submit} noValidate>
            <label htmlFor="profile-name">Full name</label>
            <input id="profile-name" name="name" value={form.name} onChange={update}
              minLength={2} required />
            <label htmlFor="profile-email">Work email</label>
            <input id="profile-email" name="email" type="email" value={form.email}
              onChange={update} required />
            {error && <p className="inline-alert" role="alert">{error}</p>}
            {success && <p className="form-success" role="status">{success}</p>}
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save profile"}
            </button>
          </form>
        </section>
        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">ORGANIZATION</p><h2>Current assignments</h2></div>
          </div>
          <dl className="detail-list">
            <div><dt>Role</dt><dd>{profile.role}</dd></div>
            <div><dt>Department</dt><dd>{profile.department?.name ?? "Not assigned"}</dd></div>
            <div>
              <dt>Teams</dt>
              <dd>{profile.teams.map((team) => team.name).join(", ") || "No team assignments"}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};

export default MyProfilePage;
