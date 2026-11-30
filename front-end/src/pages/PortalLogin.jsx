import { useEffect, useRef, useState } from "react";
import { Form, Input, Button, Card, Typography, Divider, Alert, Space, Tag, Collapse, Modal, Select } from "antd";
import {
  UserOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  NotificationOutlined,
  CalendarOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { Link, useNavigate } from "react-router-dom";
import { useErrorCard } from "../utils/ErrorHandler";
import api from "../api";
import secureStorage from "../utils/secureStorage";
import AuthBrandLogos from "../components/AuthBrandLogos";
import PinInput from "../components/PinInput";
import bgEmb from "../assets/bgemb.webp";
import "./Auth.css";
import { AuthHolidayDecor } from "../components/holiday/HolidayDecor";
import VeraAuthAssistant, { reportVeraAuthIssue } from "../components/VeraAuthAssistant";

const { Title, Text } = Typography;

const announcementTypeMeta = {
  info: {
    icon: <InfoCircleOutlined />,
    iconClassName: "auth-announcement-type-icon-info",
    tagColor: "blue",
    label: "Information",
  },
  success: {
    icon: <CheckCircleOutlined />,
    iconClassName: "auth-announcement-type-icon-success",
    tagColor: "green",
    label: "Update",
  },
  warning: {
    icon: <ExclamationCircleOutlined />,
    iconClassName: "auth-announcement-type-icon-warning",
    tagColor: "orange",
    label: "Important",
  },
  error: {
    icon: <ExclamationCircleOutlined />,
    iconClassName: "auth-announcement-type-icon-error",
    tagColor: "red",
    label: "Urgent",
  },
};

export default function PortalLogin() {
  const [loading, setLoading] = useState(false);
  const [portalSettings, setPortalSettings] = useState(null);
  const [announcement, setAnnouncement] = useState(null);
  const [credentialModalOpen, setCredentialModalOpen] = useState(false);
  const [credentialCodeRequested, setCredentialCodeRequested] = useState(false);
  const [credentialLoading, setCredentialLoading] = useState(false);
  const [pendingCredentialLogin, setPendingCredentialLogin] = useState(null);
  const [credentialForm] = Form.useForm();
  // Developer override → portal impersonation (staged: override → PIN → select).
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devStage, setDevStage] = useState("pin");
  const [devStageToken, setDevStageToken] = useState("");
  const [devSessionToken, setDevSessionToken] = useState("");
  const [devPortalUsers, setDevPortalUsers] = useState([]);
  const [devSelectedUser, setDevSelectedUser] = useState(null);
  const [devLoading, setDevLoading] = useState(false);
  // The PIN → account picker modal serves two privileged sign-ins: Developer
  // Portal access ("developer", full control) and Planning Unit access
  // ("planning", view-only, time-limited). Same steps, different endpoints.
  const [accessMode, setAccessMode] = useState("developer");
  const isPlanning = accessMode === "planning";
  const accessApi = isPlanning ? "/planning-unit" : "/dev-portal";
  const [loginForm] = Form.useForm();
  const [devForm] = Form.useForm();
  const navigate = useNavigate();
  const { showError, card: errorCard } = useErrorCard();
  const announcementType = announcement?.portalAnnouncementType || "info";
  const announcementMeta =
    announcementTypeMeta[announcementType] || announcementTypeMeta.info;
  const portalMaintenanceActive = !!portalSettings?.portalMaintenanceMode;
  const portalMaintenanceMessage =
    portalSettings?.portalMaintenanceMessage ||
    portalSettings?.portalMaintenanceReason ||
    "The portal is currently under maintenance. Please try again later.";

  useEffect(() => {
    api
      .get("/settings/app")
      .then(({ data }) => {
        setPortalSettings(data);
        const now = Date.now();
        const startsAt = data.portalAnnouncementStartAt
          ? new Date(data.portalAnnouncementStartAt).getTime()
          : null;
        const endsAt = data.portalAnnouncementEndAt
          ? new Date(data.portalAnnouncementEndAt).getTime()
          : null;
        // `portalAnnouncementLive` is judged on the server clock against the
        // active announcement's own window; the local check below stays as a
        // second gate (and for a server that predates the flag).
        const isActive =
          data.portalAnnouncementLive !== false &&
          data.portalAnnouncementEnabled &&
          data.portalAnnouncementShowOnLogin !== false &&
          (!startsAt || startsAt <= now) &&
          (!endsAt || endsAt >= now);
        setAnnouncement(isActive ? data : null);
      })
      .catch(() => {});
  }, []);

  // Show a clear "session expired" message when the API client redirected here
  // after an invalid/expired token (set in api.js), instead of a generic error.
  useEffect(() => {
    try {
      if (secureStorage.sessionGet("session_expired") === "1") {
        secureStorage.sessionRemove("session_expired");
        showError({ type: "warning", title: "Session Expired", message: "Your session has expired. Please sign in again to continue." });
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Maintenance disables sign-in AND password recovery, so offer VERA the moment
  // that state is known rather than after the user has tried and failed.
  useEffect(() => {
    if (portalMaintenanceActive) reportVeraAuthIssue("maintenance");
  }, [portalMaintenanceActive]);

  useEffect(() => {
    if (!credentialModalOpen || !pendingCredentialLogin?.user) return;
    const user = pendingCredentialLogin.user;
    credentialForm.setFieldsValue({
      email: user.email || "",
      username: user.username || user.email?.split("@")?.[0] || "",
      password: "",
      code: "",
    });
  }, [credentialForm, credentialModalOpen, pendingCredentialLogin]);

  useEffect(() => {
    if (devModalOpen && devStage === "pin") devForm.resetFields(["pin"]);
  }, [devForm, devModalOpen, devStage]);

  // Hard guard against duplicate auth requests: a fast double-click, an Enter-key
  // repeat, or a Strict-Mode re-invocation must never fire a second in-flight
  // login (each extra request counts against the auth rate limiter → 429).
  const loginInFlight = useRef(false);

  const onFinish = async (values) => {
    if (loginInFlight.current) return;
    loginInFlight.current = true;
    setLoading(true);
    try {
      const { data } = await api.post("/portal-auth/login", values);
      if (data.user?.allowCredentialSelfService) {
        setPendingCredentialLogin({
          token: data.token,
          user: data.user,
          needsVerification: data.needsVerification,
        });
        setCredentialCodeRequested(false);
        setCredentialModalOpen(true);
        return;
      }
      secureStorage.set("portal_token", data.token);
      secureStorage.setJSON("portal_user", data.user);
      // Redirect held users to the verification update form
      if (data.needsVerification) {
        navigate("/slfportal/verify-update");
      } else {
        navigate("/slfportal");
      }
    } catch (err) {
      // Developers sign in through these same fields — no separate entry point.
      // When the credentials belong to an active developer account, surface the
      // Dev Portal PIN step instead of a normal login error.
      const status = err.response?.status;
      if (navigator.onLine && (status === 401 || status === 404)) {
        const handledAsDeveloper = await tryDeveloperLogin(values);
        if (handledAsDeveloper) return;
        // Planning Unit access signs in through the same fields too.
        const handledAsPlanningUnit = await tryPlanningUnitLogin(values);
        if (handledAsPlanningUnit) return;
      }
      // Offer VERA alongside the error dialog: the modal states WHAT went wrong,
      // the hint offers help working out what to do about it.
      if (!navigator.onLine) {
        showError({ type: "offline", title: "You're Offline", message: "It seems you are not connected to the internet. Please check your connection and try again." });
        reportVeraAuthIssue("offline");
      } else if (status === 429) {
        showError({ type: "warning", title: "Too Many Attempts", message: err.response?.data?.message || "Too many login attempts. Please wait a few minutes and try again." });
        reportVeraAuthIssue("rate_limited");
      } else {
        showError({ type: "error", title: "Login Failed", message: err.response?.data?.message || "Something went wrong" });
        reportVeraAuthIssue("login_failed");
      }
    } finally {
      loginInFlight.current = false;
      setLoading(false);
    }
  };

  // Detect developer credentials entered in the normal portal login fields.
  // Returns true when the attempt was handled as a developer (PIN prompt shown
  // or a developer-specific error surfaced), false when it's not a developer so
  // the caller falls back to the standard portal login error.
  // Planning Unit credentials (a username, not an email) entered in the same
  // fields. True when handled: PIN prompt shown, or a Planning-Unit-specific
  // refusal (turned off / expired / locked) surfaced instead of "Login Failed".
  const tryPlanningUnitLogin = async ({ email, password }) => {
    try {
      const { data } = await api.post("/planning-unit/login", { username: email, password });
      setAccessMode("planning");
      setDevStageToken(data.stageToken);
      setDevStage("pin");
      setDevModalOpen(true);
      return true;
    } catch (err) {
      const status = err.response?.status;
      if (status === 403 || status === 429) {
        showError({
          type: "error",
          title: "Planning Unit Access",
          message: err.response?.data?.message || "Planning Unit access is unavailable.",
        });
        return true;
      }
      return false;
    }
  };

  const tryDeveloperLogin = async ({ email, password }) => {
    try {
      const { data } = await api.post("/dev-portal/override", { email, password });
      setAccessMode("developer");
      setDevStageToken(data.stageToken);
      setDevStage("pin");
      setDevModalOpen(true);
      return true;
    } catch (err) {
      const status = err.response?.status;
      // 400 = valid developer but no PIN configured; 403 = deactivated developer.
      if (status === 400 || status === 403) {
        showError({
          type: "error",
          title: "Developer Access",
          message: err.response?.data?.message || "Developer access is unavailable.",
        });
        return true;
      }
      // 401/other = not a developer → let the normal portal error show.
      return false;
    }
  };

  const startDeveloperAccessFromForm = async () => {
    try {
      const values = await loginForm.validateFields(["email", "password"]);
      setDevLoading(true);
      const handledAsDeveloper = await tryDeveloperLogin(values);
      if (!handledAsDeveloper) {
        showError({
          type: "error",
          title: "Developer Access",
          message: "These credentials are not an active developer account.",
        });
      }
    } catch (err) {
      if (err?.errorFields) return;
      showError({
        type: "error",
        title: "Developer Access",
        message: err.response?.data?.message || "Could not start developer portal access.",
      });
    } finally {
      setDevLoading(false);
    }
  };

  const resetDevFlow = () => {
    setDevModalOpen(false);
    setDevStage("pin");
    setDevStageToken("");
    setDevSessionToken("");
    setDevPortalUsers([]);
    setDevSelectedUser(null);
    setAccessMode("developer");
    devForm.resetFields();
  };

  const submitDevPin = async () => {
    try {
      const v = await devForm.validateFields(["pin"]);
      setDevLoading(true);
      const { data } = await api.post(
        `${accessApi}/verify-pin`,
        { pin: v.pin },
        { headers: { Authorization: `Bearer ${devStageToken}` } },
      );
      setDevSessionToken(data.sessionToken);
      const { data: users } = await api.get(`${accessApi}/portal-users`, {
        headers: { Authorization: `Bearer ${data.sessionToken}` },
      });
      setDevPortalUsers(Array.isArray(users) ? users : []);
      setDevStage("select");
    } catch (err) {
      if (err?.errorFields) return;
      Modal.error({ title: "PIN verification failed", content: err.response?.data?.message || "Incorrect PIN." });
    } finally {
      setDevLoading(false);
    }
  };

  const startImpersonation = async () => {
    if (!devSelectedUser) return;
    try {
      setDevLoading(true);
      const { data } = await api.post(
        isPlanning ? "/planning-unit/open" : "/dev-portal/impersonate",
        { portalUserId: devSelectedUser },
        { headers: { Authorization: `Bearer ${devSessionToken}` } },
      );
      secureStorage.set("portal_token", data.token);
      if (isPlanning) {
        // View-only Planning Unit session. The server refuses every write from
        // this token; these flags drive the banner and the portal's notices.
        secureStorage.setJSON("portal_user", {
          ...data.user,
          developerContext: true,
          planningUnit: true,
          readOnly: true,
          developerEmail: data.viewer || "Planning Unit",
          planningUnitValidUntil: data.validUntil || null,
        });
        resetDevFlow();
        navigate("/slfportal");
        return;
      }
      // The token issued here is the DEVELOPER's, carrying an explicit portal
      // context — it is not the portal user's own token. The session is read-only
      // and the backend enforces that; these flags only drive the UI badge and
      // disable the write controls.
      secureStorage.setJSON("portal_user", {
        ...data.user,
        devImpersonation: true,
        developerContext: true,
        readOnly: data.readOnly !== false,
        developerEmail: data.developerEmail || "",
      });
      resetDevFlow();
      navigate("/slfportal");
    } catch (err) {
      Modal.error({ title: "Could not start session", content: err.response?.data?.message || "Failed to start debug session." });
    } finally {
      setDevLoading(false);
    }
  };

  const requestCredentialCode = async () => {
    try {
      const values = await credentialForm.validateFields(["email", "username", "password"]);
      setCredentialLoading(true);
      await api.post("/portal-auth/credentials/request-code", values, {
        headers: pendingCredentialLogin?.token
          ? { Authorization: `Bearer ${pendingCredentialLogin.token}` }
          : undefined,
      });
      setCredentialCodeRequested(true);
      Modal.success({
        title: "Verification code sent",
        content: "Please check your registered email for the 6-digit verification code.",
      });
    } catch (err) {
      if (err?.errorFields) return;
      Modal.error({
        title: "Could not send code",
        content: err.response?.data?.message || "Please check your registered email and try again.",
      });
    } finally {
      setCredentialLoading(false);
    }
  };

  const updateCredentials = async () => {
    try {
      const values = await credentialForm.validateFields();
      setCredentialLoading(true);
      await api.post("/portal-auth/credentials/update", values, {
        headers: pendingCredentialLogin?.token
          ? { Authorization: `Bearer ${pendingCredentialLogin.token}` }
          : undefined,
      });
      setCredentialModalOpen(false);
      setCredentialCodeRequested(false);
      setPendingCredentialLogin(null);
      credentialForm.resetFields();
      Modal.success({
        title: "Credentials updated",
        content: "You can now log in using your updated username and password.",
      });
    } catch (err) {
      if (err?.errorFields) return;
      Modal.error({
        title: "Could not update credentials",
        content: err.response?.data?.message || "Please verify the code and try again.",
      });
    } finally {
      setCredentialLoading(false);
    }
  };

  return (
    <div className="auth-page">
      {errorCard}
      <div className="auth-page-bg" style={{ backgroundImage: `url(${bgEmb})` }} />
      <div className="auth-page-overlay" />
      <div className="auth-page-sweep" />
      <div className="auth-page-grid" />
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />
      <div className="auth-orb auth-orb-3" />
      <AuthHolidayDecor />

      <div className="auth-center">
        <div className="auth-brand-header">
          <AuthBrandLogos />
          <Title level={2} className="auth-brand-title">SLF Portal</Title>
          <Text className="auth-brand-subtitle">Sanitary Landfill Generators Portal</Text>
          <div className="auth-features">
            <span className="auth-feature-item"><span className="auth-feature-dot" />SLF Data Submission</span>
            <span className="auth-feature-item"><span className="auth-feature-dot" />Track Your Submissions</span>
            <span className="auth-feature-item"><span className="auth-feature-dot" />Real-time Status Updates</span>
          </div>
        </div>

        <div className="auth-card-wrapper auth-card-wrapper-login">
          {portalMaintenanceActive && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 14, textAlign: "left" }}
              title="Portal maintenance in progress"
              description={portalMaintenanceMessage}
            />
          )}
          {announcement && (
            <Collapse
              className="auth-announcement-collapse"
              size="small"
              defaultActiveKey={[]}
              style={{ marginBottom: 14, textAlign: "left" }}
              items={[{
                key: "announcement",
                label: (
                  <div className="auth-announcement-header">
                    <div className="auth-announcement-heading">
                      <span className="auth-announcement-bell">
                        <NotificationOutlined />
                      </span>
                      <div className="auth-announcement-heading-copy">
                        <div className="auth-announcement-title-row">
                          <span className="auth-announcement-title-text">
                            {announcement.portalAnnouncementTitle || "SLF Portal Announcement"}
                          </span>
                          <Tag color={announcementMeta.tagColor} className="auth-announcement-tag">
                            {announcementMeta.label}
                          </Tag>
                        </div>
                        <div className="auth-announcement-subline">
                          <span className={`auth-announcement-type-icon ${announcementMeta.iconClassName}`}>
                            {announcementMeta.icon}
                          </span>
                          <span>Posted advisory</span>
                          <span className="auth-announcement-subline-sep">•</span>
                          <CalendarOutlined />
                          <span>
                            {announcement.portalAnnouncementStartAt
                              ? new Date(announcement.portalAnnouncementStartAt).toLocaleDateString()
                              : "Active now"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ),
                children: (
                  <div className="auth-announcement-body">
                    <div className="auth-announcement-body-meta">
                      <span className={`auth-announcement-type-icon ${announcementMeta.iconClassName}`}>
                        {announcementMeta.icon}
                      </span>
                      <Text className="auth-announcement-body-label">
                        {announcementMeta.label} notice for portal users
                      </Text>
                    </div>
                    <div className="auth-announcement-scroll">
                      <div className="auth-announcement-message">
                        {announcement.portalAnnouncementMessage}
                      </div>
                    </div>
                  </div>
                ),
              }]}
            />
          )}
          <Card className="auth-card" variant="borderless">
            <div className="auth-card-header">
              <div className="auth-avatar"><UserOutlined /></div>
              <Title level={3} className="auth-card-title">Portal Login</Title>
              <Text className="auth-card-subtitle">Sign in with your portal account</Text>
              <div className="auth-card-badge auth-card-badge-portal">SLF Portal</div>
            </div>

            <Form form={loginForm} name="portal-login" size="large" onFinish={onFinish} layout="vertical" requiredMark={false} className="auth-form">
              <Form.Item name="email" label="Email" rules={[{ required: true, message: "Please enter your email" }]}>
                <Input prefix={<UserOutlined style={{ color: "#1a3353" }} />} placeholder="email address" disabled={portalMaintenanceActive} />
              </Form.Item>
              <Form.Item name="password" label="Password" rules={[{ required: true, message: "Please enter your password" }]}>
                <Input.Password prefix={<LockOutlined style={{ color: "#1a3353" }} />} placeholder="password" disabled={portalMaintenanceActive} />
              </Form.Item>
              <Form.Item style={{ marginBottom: 16, marginTop: 8 }}>
                <Button className="auth-btn-primary" type="primary" htmlType="submit" loading={loading} block disabled={portalMaintenanceActive}>Sign In</Button>
              </Form.Item>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: -8, marginBottom: 8, flexWrap: "wrap" }}>
                {/* <Button
                  type="link"
                  size="small"
                  className="auth-forgot-link"
                  style={{ padding: 0 }}
                  onClick={() => {
                    setCredentialModalOpen(true);
                    setCredentialCodeRequested(false);
                    setPendingCredentialLogin(null);
                    credentialForm.resetFields();
                  }}
                >
                  Update credentials
                </Button> */}
                {portalMaintenanceActive ? (
                  <Text type="secondary">Password recovery is unavailable during maintenance.</Text>
                ) : (
                  <Link to="/slfportal/forgot-password" className="auth-forgot-link">Forgot password?</Link>
                )}
                {/* <Button
                  type="link"
                  size="small"
                  icon={<SafetyCertificateOutlined />}
                  className="auth-forgot-link"
                  style={{ padding: 0 }}
                  loading={devLoading && !devModalOpen}
                  disabled={portalMaintenanceActive}
                  onClick={startDeveloperAccessFromForm}
                >
                  Developer Portal Access
                </Button> */}
              </div>
            </Form>

            <Divider plain className="auth-divider">
              <Text type="secondary" style={{ fontSize: 13 }}>Don&apos;t have an account?</Text>
            </Divider>
            <div style={{ textAlign: "center" }}>
              {portalMaintenanceActive ? (
                <Button className="auth-btn-secondary" type="default" block disabled>
                  Registration unavailable during maintenance
                </Button>
              ) : (
                <Link to="/slfportal/signup">
                  <Button className="auth-btn-secondary" type="default" block>Register for Portal</Button>
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="auth-page-footer">&copy; 2026 EMBR3 &mdash; Ecological Solid Waste Management Section</div>
      <Modal
        title={
          <Space>
            <SafetyCertificateOutlined />
            {pendingCredentialLogin ? "Credential Update Required" : "Update Portal Credentials"}
          </Space>
        }
        open={credentialModalOpen}
        mask={{ closable: !pendingCredentialLogin }}
        keyboard={!pendingCredentialLogin}
        onCancel={() => {
          setCredentialModalOpen(false);
          setCredentialCodeRequested(false);
          setPendingCredentialLogin(null);
        }}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setCredentialModalOpen(false);
              setCredentialCodeRequested(false);
              setPendingCredentialLogin(null);
            }}
          >
            {pendingCredentialLogin ? "Back to Login" : "Cancel"}
          </Button>,
          <Button key="code" loading={credentialLoading} onClick={requestCredentialCode}>
            Send Code
          </Button>,
          <Button
            key="update"
            type="primary"
            loading={credentialLoading}
            disabled={!credentialCodeRequested}
            onClick={updateCredentials}
          >
            Save Credentials
          </Button>,
        ]}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          title="Email verification is required before saving credential changes."
          description={
            pendingCredentialLogin
              ? "Your administrator enabled credential updating for this account. Please update your username and/or password before entering the portal."
              : "This option is available only when the administrator enables credential updates for your portal account."
          }
        />
        <Form form={credentialForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="email"
            label="Registered Email"
            rules={[
              { required: true, message: "Enter your registered email" },
              { type: "email", message: "Enter a valid email" },
            ]}
          >
            <Input prefix={<UserOutlined />} placeholder="email address" />
          </Form.Item>
          <Form.Item
            name="username"
            label="New Username"
            rules={[{ required: true, message: "Username is required" }]}
          >
            <Input prefix={<UserOutlined />} placeholder="New username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="New Password"
            extra="Leave blank only if you want to update the username."
            rules={[{ min: 6, message: "Password must be at least 6 characters" }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="New password" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Verification Code"
            rules={[{ required: true, message: "Enter the verification code" }]}
          >
            <Input placeholder="6-digit code" disabled={!credentialCodeRequested} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <SafetyCertificateOutlined />
            {isPlanning ? "Planning Unit Access (View-only)" : "Developer Portal Access (Debug)"}
          </Space>
        }
        open={devModalOpen}
        onCancel={resetDevFlow}
        footer={
          devStage === "pin"
            ? [
                <Button key="cancel" onClick={resetDevFlow}>Cancel</Button>,
                <Button key="verify" type="primary" loading={devLoading} onClick={submitDevPin}>Verify PIN</Button>,
              ]
            : [
                <Button key="cancel" onClick={resetDevFlow}>Cancel</Button>,
                <Button key="start" type="primary" danger={!isPlanning} loading={devLoading} disabled={!devSelectedUser} onClick={startImpersonation}>
                  {isPlanning ? "Open View-only" : "Start Debug Session"}
                </Button>,
              ]
        }
        destroyOnHidden
        width={900}
      >
        {/* <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          title="Developer-only debug access"
          description="Your developer credentials were verified. Enter the Dev Portal PIN to open a selected portal user's session for debugging. Every impersonation is logged."
        /> */}
        <Form form={devForm} layout="vertical" requiredMark={false}>
          {devStage === "pin" && (
            <>
              <div
                className="dev-pin-intro"
                style={{
                  marginBottom: 16,
                  padding: "14px 16px",
                  borderRadius: 12,
                  background: "linear-gradient(135deg, #fff7e6 0%, #fff1f0 100%)",
                  border: "1px solid #ffd591",
                }}
              >
                <Text strong style={{ display: "block", color: "#ad4e00", marginBottom: 4 }}>
                  {isPlanning ? "Enter Planning Unit PIN" : "Enter Dev Portal PIN"}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {isPlanning
                    ? "Use the 6-digit PIN issued to the Planning Unit by the EMB Region III system administrator. This access is view-only."
                    : "Use the 6-digit PIN configured in Developer > App Settings > Dev Portal Credential."}
                </Text>
              </div>
              <Form.Item
                name="pin"
                rules={[
                  { required: true, message: "Enter the PIN" },
                  {
                    pattern: /^\d{6}$/,
                    message: "PIN must be exactly 6 digits.",
                  },
                ]}
              >
                {/* Six individual boxes with auto-advance, backspace navigation
                    and paste support. Form.Item injects value/onChange, so the
                    joined string is what the field validates and submits. */}
                <PinInput
                  length={6}
                  masked
                  autoFocus
                  disabled={devLoading}
                  onComplete={submitDevPin}
                />
              </Form.Item>
              <div style={{ textAlign: "center", marginTop: -4, marginBottom: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Enter the full 6-digit PIN.
                </Text>
              </div>
            </>
          )}
          {devStage === "select" && (
            <Form.Item label={isPlanning ? "Select the SLF portal account to view" : "Select a portal user to debug"}>
              <Select
                showSearch
                placeholder="Choose a portal account"
                value={devSelectedUser}
                onChange={setDevSelectedUser}
                optionFilterProp="searchText"
                options={devPortalUsers.map((u) => {
                  // "Province - SLF Name", exactly as the SLF Data Table names the
                  // facility (resolved server-side from the facility record).
                  const names = Array.isArray(u.assignedSlfName)
                    ? u.assignedSlfName.filter(Boolean)
                    : [u.assignedSlfName].filter(Boolean);
                  const facilities = (u.slfLabels || []).filter(Boolean).length
                    ? u.slfLabels.filter(Boolean)
                    : names.map((n) => [u.province, n].filter(Boolean).join(" - "));
                  // ONE facility on the selected line, never a comma-joined list.
                  // An account assigned several SLFs (ESWM R3: Maria Aurora, Porac
                  // and Prime Waste Solution) read as one long line the box cut off
                  // mid-name — "…Maria Aurora Sanitary Landfill Facility, Pampanga
                  // - Porac…" — so it looked like a garbled second Maria Aurora.
                  const primary = facilities[0] || u.companyName || u.email;
                  const more = facilities.length - 1;
                  return {
                    value: u._id,
                    label: more > 0 ? `${primary} (+${more} more)` : primary,
                    searchText: [...facilities, u.companyName, u.email].filter(Boolean).join(" "),
                    facilities,
                    account: u.companyName || u.email,
                  };
                })}
                // In the open list, a multi-SLF account shows every facility on
                // its own line plus the account it belongs to, so it is never
                // mistaken for the operator's own single-SLF account.
                optionRender={(option) => {
                  const { facilities = [], account } = option.data;
                  if (facilities.length <= 1) return option.data.label;
                  return (
                    <div style={{ whiteSpace: "normal", lineHeight: 1.35, padding: "2px 0" }}>
                      <div style={{ fontWeight: 600 }}>
                        {account}{" "}
                        <Tag color="blue" style={{ fontSize: 10, marginInlineStart: 4 }}>
                          {facilities.length} SLFs
                        </Tag>
                      </div>
                      {facilities.map((name) => (
                        <div key={name} style={{ fontSize: 12, color: "#595959" }}>
                          • {name}
                        </div>
                      ))}
                    </div>
                  );
                }}
                style={{ width: "100%" }}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
      <VeraAuthAssistant page="portal-login" />
    </div>
  );
}
