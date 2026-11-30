import { useState, useEffect, useCallback, Children, isValidElement } from "react";
import {
  Card,
  Typography,
  Form,
  Input,
  Select,
  Switch,
  InputNumber,
  Button,
  Divider,
  Row,
  Col,
  Spin,
  Tag,
  Descriptions,
  Space,
  Badge,
  Popconfirm,
  Tabs,
  Tooltip,
  Empty,
  Alert,
  DatePicker,
  Modal,
  Collapse,
  Table,
  Drawer,
  List,
  Skeleton,
} from "antd";
import {
  SettingOutlined,
  MailOutlined,
  LockOutlined,
  ToolOutlined,
  RobotOutlined,
  GlobalOutlined,
  BgColorsOutlined,
  SaveOutlined,
  DatabaseOutlined,
  UserOutlined,
  FileTextOutlined,
  ReloadOutlined,
  DeleteOutlined,
  StopOutlined,
  DownloadOutlined,
  CloudDownloadOutlined,
  TeamOutlined,
  UndoOutlined,
  ExclamationCircleOutlined,
  NotificationOutlined,
  DashboardOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  ApartmentOutlined,
  ContainerOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SearchOutlined,
  FundProjectionScreenOutlined,
  BankOutlined,
  CarOutlined,
  SafetyCertificateOutlined,
  SwapOutlined,
  BarChartOutlined,
  EnvironmentOutlined,
  AimOutlined,
  HistoryOutlined,
  SendOutlined,
  PlusOutlined,
  EditOutlined,
  UnlockOutlined,
  DisconnectOutlined,
  ApiOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ExperimentOutlined,
  FolderOpenOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import AccountSettings from "./AccountSettings";
import Swal from "sweetalert2";
import api from "../../api";
import ThemeColorTemplates from "./ThemeColorTemplates";
import { withSizeChanger } from "../../utils/tablePagination";
import secureStorage from "../../utils/secureStorage";
import dayjs from "dayjs";
import ResponsiveTable from "./shared/ResponsiveTable";
import DummyDataConfig from "./DummyDataConfig";
import SLFDataTableFiles from "./SLFDataTableFiles";
import SubmissionRawData from "./SubmissionRawData";
import AutomationAgentSettings from "./AutomationAgentSettings";
import PortalUserRules from "./PortalUserRules";
import AnnouncementManager from "./AnnouncementManager";
import PlanningUnitAccessCard from "./PlanningUnitAccessCard";
import Region3LguData from "./Region3LguData";
import VeraWorkarounds from "./VeraWorkarounds";

const { Title, Text } = Typography;
const { Option } = Select;
const { TextArea } = Input;
const { RangePicker } = DatePicker;

// Severity → colour + label for VERA log findings. Colour is never the ONLY
// signal: the label is always rendered beside it.
const VERA_SEVERITY = {
  critical: { color: "red", label: "Critical" },
  warning: { color: "orange", label: "Warning" },
  recommendation: { color: "blue", label: "Recommendation" },
  informational: { color: "default", label: "Informational" },
};

// App Settings had grown to 13 flat top-level tabs. They are grouped here by
// responsibility — the tab PANES themselves are untouched, this only decides
// which group each one hangs under. `tabs` lists the leaf keys in display order;
// a leaf that is conditionally rendered (e.g. dummy-data) simply won't appear.
//
// Direct navigation still uses the LEAF key (AdminHome passes e.g.
// "announcements" as initialActiveKey) — the owning group is resolved from it,
// so existing deep links keep working unchanged.
const TAB_GROUPS = [
  {
    key: "grp-general",
    label: "General",
    icon: <GlobalOutlined />,
    tabs: ["general", "dashboard-display", "announcements"],
  },
  {
    key: "grp-submissions",
    label: "Submissions & Data",
    icon: <DatabaseOutlined />,
    tabs: ["volume-analysis", "submission-raw-data", "region3-lgu"],
  },
  {
    key: "grp-maintenance",
    label: "Data Maintenance",
    icon: <DeleteOutlined />,
    tabs: [
      "non-operational-slf",
      "deleted-submissions",
      "deleted-slf-data",
      "slf-data-files",
      "dummy-data",
    ],
  },
  {
    key: "grp-integrations",
    label: "Integrations & Services",
    icon: <MailOutlined />,
    tabs: ["portal-email"],
  },
  {
    key: "grp-security",
    label: "Security & Access",
    icon: <LockOutlined />,
    tabs: ["security", "portal-security", "portal-rules", "dev-portal-credential"],
  },
  {
    key: "grp-system",
    label: "System & Logs",
    icon: <ToolOutlined />,
    tabs: ["system", "automation-agent", "vera-workarounds"],
  },
];

const LEAF_TO_GROUP = new Map(
  TAB_GROUPS.flatMap((group) => group.tabs.map((leaf) => [leaf, group.key])),
);

// Leaf tab labels are authored as `<span><SomeIcon /> Name</span>`. Second-level
// subtabs render without their icon (the group nav above them already carries
// one), so drop the element children and keep the text. Falls back to the
// original label if there is no text to salvage.
function stripLabelIcon(label) {
  if (!isValidElement(label)) return label;
  const text = Children.toArray(label.props?.children ?? [])
    .filter((child) => typeof child === "string" || typeof child === "number")
    .join("")
    .trim();
  return text || label;
}

export default function DeveloperSettings({onSettingsSaved, isDark, isDeveloper = false, initialActiveKey = "general"}) {
  // Tab selection is tracked by LEAF key; the group is derived from it. Callers
  // (and the AdminHome deep links) therefore keep passing plain leaf keys.
  const [activeLeaf, setActiveLeaf] = useState(initialActiveKey);
  const activeGroup = LEAF_TO_GROUP.get(activeLeaf) || TAB_GROUPS[0].key;

  // AdminHome flips initialActiveKey to jump straight to a pane (e.g. from an
  // announcement notification), so follow it rather than only reading it once.
  useEffect(() => {
    if (initialActiveKey && LEAF_TO_GROUP.has(initialActiveKey)) setActiveLeaf(initialActiveKey);
  }, [initialActiveKey]);

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [emailForm] = Form.useForm();

  // SMTP / Email config state
  const [emailStatus, setEmailStatus] = useState(null); // null | "ok" | "error"
  const [emailStatusMsg, setEmailStatusMsg] = useState("");
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailTesting, setEmailTesting] = useState(false);
  const [smtpProvider, setSmtpProvider] = useState("smtp");
  const [emailMaintenanceActive, setEmailMaintenanceActive] = useState(false);
  const [driveStatus, setDriveStatus] = useState(null);
  const [driveStatusMsg, setDriveStatusMsg] = useState("");
  const [driveTestResult, setDriveTestResult] = useState(null);
  const [driveTesting, setDriveTesting] = useState(false);
  const [driveMaintenance, setDriveMaintenance] = useState(false);
  const [driveMaintenanceMsg, setDriveMaintenanceMsg] = useState("");
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveConfig, setDriveConfig] = useState(null); // { ok, missing[], authMethod }
  const [driveVerified, setDriveVerified] = useState(false); // true after a real test-upload passes
  // Dev Portal Credential (developer-only portal impersonation for debugging)
  const [devPortalStatus, setDevPortalStatus] = useState(null); // { pinSet, locked, lockedUntil, overrideUsername }
  const [devPinForm] = Form.useForm();
  const [devPinSaving, setDevPinSaving] = useState(false);
  const [devPinRegenerating, setDevPinRegenerating] = useState(false);

  // SLF Portal sensitive-value masking (developer-only global privacy toggle)
  const [slfMask, setSlfMask] = useState({ maskSensitiveSlfValues: false, updatedAt: null, audit: [] });
  const [slfMaskSaving, setSlfMaskSaving] = useState(false);

  // Test-upload modal
  const [testUploadModal, setTestUploadModal] = useState({ open: false });
  const [testUploading, setTestUploading] = useState(false);
  const [testUploadResults, setTestUploadResults] = useState(null);
  const [testFileType, setTestFileType] = useState("text");
  const [testKeep, setTestKeep] = useState(false);

  // Collapsible left menu
  const [menuCollapsed, setMenuCollapsed] = useState(false);

  // Logs state
  const [logs, setLogs] = useState([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [veraDevMode, setVeraDevMode] = useState(true);
  const [veraDevModeSaving, setVeraDevModeSaving] = useState(false);
  const [logLevel, setLogLevel] = useState("all");
  const [logSearch, setLogSearch] = useState("");
  // Server-side paging: the table shows exactly the page the API returned, so the
  // browser never holds more than `pageSize` rows regardless of how many logs
  // exist. `logsTotal` drives the pager, and it is the SERVER's total.
  const [logPage, setLogPage] = useState(1);
  const [logPageSize, setLogPageSize] = useState(50);
  const [logRange, setLogRange] = useState(null); // [dayjs, dayjs] | null
  const [logUser, setLogUser] = useState("");
  const [logBusy, setLogBusy] = useState(""); // "export" | "backup" | "analyze"
  const [veraLogOpen, setVeraLogOpen] = useState(false);
  const [veraLogResult, setVeraLogResult] = useState(null);

  // Deleted submissions state
  const [deletedEntries, setDeletedEntries] = useState([]);
  const [deletedLoading, setDeletedLoading] = useState(false);
  const [deletedSlfEntries, setDeletedSlfEntries] = useState([]);
  const [deletedSlfLoading, setDeletedSlfLoading] = useState(false);
  const [portalSecurityUsers, setPortalSecurityUsers] = useState([]);
  const [portalSecurityLoading, setPortalSecurityLoading] = useState(false);
  const [portalSecuritySearch, setPortalSecuritySearch] = useState("");
  const [portalSecurityModal, setPortalSecurityModal] = useState({ open: false, record: null });
  const [portalPasswordModal, setPortalPasswordModal] = useState({ open: false, record: null });
  const [portalWarningModal, setPortalWarningModal] = useState({ open: false, record: null });
  const [portalAccessModal, setPortalAccessModal] = useState({ open: false, record: null });
  const [portalAccessCellOptions, setPortalAccessCellOptions] = useState([]);
  const [portalAccessCellLoading, setPortalAccessCellLoading] = useState(false);
  const [portalSecuritySaving, setPortalSecuritySaving] = useState(false);
  const [portalSecurityForm] = Form.useForm();
  const [portalPasswordForm] = Form.useForm();
  const [portalWarningForm] = Form.useForm();
  const [portalAccessForm] = Form.useForm();
  const [submissionRecordModal, setSubmissionRecordModal] = useState({ open: false, user: null });
  const [submissionRecords, setSubmissionRecords] = useState([]);
  const [submissionRecordsLoading, setSubmissionRecordsLoading] = useState(false);

  // Dashboard display settings
  const DASHBOARD_TABS = [
    { key: "swm-plan", label: "10-Year SWM Plan", icon: <FundProjectionScreenOutlined /> },
    { key: "funded-mrf", label: "Funded MRF", icon: <BankOutlined /> },
    { key: "lgu-mrf", label: "LGU Initiated MRF", icon: <ApartmentOutlined /> },
    { key: "trash-traps", label: "Trash Traps", icon: <DeleteOutlined /> },
    { key: "swm-equip", label: "SWM Equipment", icon: <CarOutlined /> },
    { key: "slf-monitoring", label: "SLF Monitoring", icon: <BankOutlined /> },
    { key: "open-dumpsites", label: "Open Dumpsites", icon: <EnvironmentOutlined /> },
    { key: "residual-containment", label: "Residual Containment", icon: <SafetyCertificateOutlined /> },
    { key: "transfer-stations", label: "Transfer Stations", icon: <SwapOutlined /> },
    { key: "pds-scoping", label: "PDS (Scoping)", icon: <FileTextOutlined /> },
    { key: "tech-assist", label: "Technical Assistance", icon: <ToolOutlined /> },
    { key: "lgu-diversion", label: "LGU Assist & Diversion", icon: <TeamOutlined /> },
    { key: "data-history", label: "Data History", icon: <HistoryOutlined /> },
  ];
  const [dashboardTabs, setDashboardTabs] = useState({});
  const [dashSaving, setDashSaving] = useState(false);
  const historicalYearOptions = Array.from(
    { length: new Date().getFullYear() - 1999 },
    (_, i) => {
      const year = new Date().getFullYear() - i;
      return { label: String(year), value: year };
    }
  );

  useEffect(() => {
    if (typeof document !== "undefined" && !document.getElementById("portal-action-icon-styles")) {
      const style = document.createElement("style");
      style.id = "portal-action-icon-styles";
      style.innerHTML = `
        .portal-action-icons .ant-btn { transition: transform 0.18s ease, background 0.18s ease; }
        .portal-action-icons .ant-btn:hover { transform: translateY(-2px) scale(1.12); }
        @keyframes portalActionPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.18); }
        }
        .portal-action-icons .portal-action-active { animation: portalActionPulse 1.6s ease-in-out infinite; }
      `;
      document.head.appendChild(style);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchLogs({ showLoading: true });
    if (initialActiveKey === "portal-security") fetchPortalSecurityUsers();
    // Passive Google Drive configuration check (no network call to Drive) so a
    // readable warning can be shown when required env vars are missing.
    api
      .get("/settings/app/drive-status")
      .then(({ data }) => setDriveConfig(data))
      .catch(() => setDriveConfig(null));
    loadDevPortalStatus();
    loadSlfMask();
    const logInterval = setInterval(() => fetchLogs({ showLoading: false }), 8000);
    return () => clearInterval(logInterval);
  }, []);

  const fetchSettings = async () => {
    try {
      const { data } = await api.get("/settings/app");
      setSettings(data);
      setVeraDevMode(data.veraDeveloperMode !== false);
      form.setFieldsValue({
        ...data,
        portalAnnouncementType: data.portalAnnouncementType || "info",
        portalAnnouncementShowOnLogin:
          data.portalAnnouncementShowOnLogin !== false,
        portalAnnouncementShowInPortal:
          data.portalAnnouncementShowInPortal !== false,
        portalAnnouncementDismissible:
          data.portalAnnouncementDismissible !== false,
        portalAnnouncementStartAt: data.portalAnnouncementStartAt
          ? dayjs(data.portalAnnouncementStartAt)
          : null,
        portalAnnouncementEndAt: data.portalAnnouncementEndAt
          ? dayjs(data.portalAnnouncementEndAt)
          : null,
      });
      // Populate email form
      const provider = data.smtpProvider && data.smtpProvider !== "none"
        ? data.smtpProvider
        : data.smtpConfigured ? "smtp" : "gmail-apppw";  // default to Gmail since .env uses Gmail
      setSmtpProvider(provider);
      emailForm.setFieldsValue({
        smtpProvider:              provider,
        smtpHost:                  data.smtpHost  || (provider === "gmail-apppw" ? "smtp.gmail.com" : ""),
        smtpPort:                  data.smtpPort  || 587,
        smtpUser:                  data.smtpUser  || "",
        smtpPass:                  data.smtpPass  || "",
        smtpSecure:                data.smtpSecure || false,
        smtpFrom:                  data.smtpFrom  || "",
        emailNotificationsEnabled: data.emailNotificationsEnabled !== false,
        emailMaintenanceMode:      !!data.emailMaintenanceMode,
        emailMaintenanceMessage:   data.emailMaintenanceMessage || "Email notifications are temporarily disabled for maintenance.",
        sendTestTo:                "",
      });
      setEmailMaintenanceActive(!!data.emailMaintenanceMode);
      setDriveMaintenance(!!data.driveMaintenanceMode);
      setDriveMaintenanceMsg(data.driveMaintenanceMessage || "Google Drive is temporarily unavailable. File uploads are disabled.");
      // Parse dashboardTabs map
      if (data.dashboardTabs) {
        const parsed = typeof data.dashboardTabs === "object" ? data.dashboardTabs : {};
        setDashboardTabs(parsed);
      }
    } catch {
      Swal.fire("Error", "Could not load settings", "error");
    } finally {
      setLoading(false);
    }
  };


  /**
   * The exact query the API is looking at, in one place.
   *
   * Export, Backup and VERA analysis all send THIS object, which is what makes
   * "the export respects the filters on screen" true rather than aspirational.
   */
  const buildLogParams = (over = {}) => {
    const level = over.level ?? logLevel;
    const search = over.search ?? logSearch;
    const user = over.user ?? logUser;
    const range = over.range ?? logRange;
    const params = {};
    if (level && level !== "all") params.level = level;
    if (search?.trim()) params.search = search.trim();
    if (user?.trim()) params.user = user.trim();
    if (range?.[0]) params.from = range[0].startOf("day").toISOString();
    if (range?.[1]) params.to = range[1].endOf("day").toISOString();
    return params;
  };

  const fetchLogs = async (options = {}) => {
    const showLoading = options.showLoading !== false;
    // level/search/user/range are resolved inside buildLogParams — passing
    // `options` straight through keeps one source of truth for the query.
    const page = options.page ?? logPage;
    const limit = options.limit ?? logPageSize;
    if (showLoading) setLogsLoading(true);
    try {
      // page + limit, never a bare limit: the server returns ONE page and the
      // total, so the 100-record ceiling is gone without the browser ever
      // holding the whole collection.
      const params = { ...buildLogParams(options), page, limit };
      const { data } = await api.get("/logs", { params });
      setLogs(data.logs || []);
      setLogsTotal(data.pagination?.total ?? data.total ?? 0);
    } catch {
      setLogs([]);
    } finally {
      if (showLoading) setLogsLoading(false);
    }
  };

  /**
   * Download a filtered CSV / NDJSON produced by the SERVER.
   *
   * Fetched as a blob rather than navigated to, because the API requires a bearer
   * token that a plain <a href> cannot carry. The server streams the rows, so a
   * large window never materialises in React.
   */
  const downloadLogs = async (kind) => {
    setLogBusy(kind);
    try {
      const { data, headers } = await api.get(`/logs/${kind}`, {
        params: buildLogParams(),
        responseType: "blob",
      });
      const stampName = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const name = kind === "export"
        ? `system-logs-${stampName}.csv`
        : `system-logs-backup-${stampName}.ndjson`;
      const url = window.URL.createObjectURL(new Blob([data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      const rows = headers?.["x-export-rows"] || headers?.["x-backup-rows"];
      Swal.fire({
        icon: "success",
        title: kind === "export" ? "Export ready" : "Backup ready",
        text: rows
          ? `${Number(rows).toLocaleString()} record(s) written. Original logs were not modified.`
          : "Download started.",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch {
      Swal.fire("Error", `Could not ${kind === "export" ? "export" : "back up"} the logs.`, "error");
    } finally {
      setLogBusy("");
    }
  };

  /** Run VERA detection over the same window the table is showing. */
  const analyzeLogsWithVera = async () => {
    setLogBusy("analyze");
    setVeraLogOpen(true);
    setVeraLogResult(null);
    try {
      const { data } = await api.get("/logs/analyze", { params: buildLogParams() });
      setVeraLogResult(data);
    } catch {
      // A VERA failure must not take the logs page down — show it inline.
      setVeraLogResult({ findings: [], scanned: 0, error: "VERA could not analyze this log window." });
    } finally {
      setLogBusy("");
    }
  };

  const clearLogs = async () => {
    try {
      await api.delete("/logs");
      setLogs([]);
      setLogsTotal(0);
      Swal.fire({ icon: "success", title: "Logs cleared", timer: 800, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not clear logs", "error");
    }
  };

  // ── Deleted Submissions ──
  const fetchDeletedEntries = async () => {
    setDeletedLoading(true);
    try {
      const { data } = await api.get("/data-slf/trash/list");
      setDeletedEntries(data);
    } catch { /* silent */ }
    finally { setDeletedLoading(false); }
  };

  const restoreEntry = async (id) => {
    try {
      await api.patch(`/data-slf/${id}/restore`);
      setDeletedEntries((prev) => prev.filter((d) => d._id !== id));
      Swal.fire({ icon: "success", title: "Restored", text: "Submission restored successfully", timer: 1200, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not restore submission", "error");
    }
  };

  const permanentDelete = async (id) => {
    try {
      await api.delete(`/data-slf/${id}/permanent`);
      setDeletedEntries((prev) => prev.filter((d) => d._id !== id));
      Swal.fire({ icon: "success", title: "Permanently Deleted", timer: 1000, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not delete submission", "error");
    }
  };

  // ── Deleted SLF Data ──
  const fetchDeletedSlfEntries = async () => {
    setDeletedSlfLoading(true);
    try {
      const { data } = await api.get("/slf-facilities/trash/list");
      setDeletedSlfEntries(data);
    } catch {
      /* silent */
    } finally {
      setDeletedSlfLoading(false);
    }
  };

  const restoreSlfEntry = async (id) => {
    try {
      await api.patch(`/slf-facilities/${id}/restore`);
      setDeletedSlfEntries((prev) => prev.filter((d) => d._id !== id));
      Swal.fire({ icon: "success", title: "Restored", text: "SLF data restored successfully", timer: 1200, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not restore SLF data", "error");
    }
  };

  const permanentDeleteSlfEntry = async (id) => {
    try {
      await api.delete(`/slf-facilities/${id}/permanent`);
      setDeletedSlfEntries((prev) => prev.filter((d) => d._id !== id));
      Swal.fire({ icon: "success", title: "Permanently Deleted", timer: 1000, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not delete SLF data", "error");
    }
  };

  const fetchPortalSecurityUsers = async () => {
    setPortalSecurityLoading(true);
    try {
      const { data } = await api.get("/portal-users");
      setPortalSecurityUsers(Array.isArray(data) ? data : []);
    } catch {
      Swal.fire("Error", "Could not load portal users", "error");
    } finally {
      setPortalSecurityLoading(false);
    }
  };

  const openPortalSecurityModal = (record) => {
    setPortalSecurityModal({ open: true, record });
    portalSecurityForm.setFieldsValue({
      username: record.username || record.email?.split("@")?.[0] || "",
      email: record.email || "",
      blocked: !!record.blocked,
      blockedReason: record.blockedReason || "",
      maintenanceMode: !!record.maintenanceMode,
      maintenanceReason: record.maintenanceReason || "",
      verificationRequired: !!record.verificationRequired,
      allowCredentialSelfService: !!record.allowCredentialSelfService,
    });
  };

  const savePortalSecurity = async () => {
    setPortalSecuritySaving(true);
    try {
      const values = await portalSecurityForm.validateFields();
      const { data } = await api.patch(`/portal-users/${portalSecurityModal.record._id}/security`, values);
      setPortalSecurityUsers((prev) => prev.map((u) => u._id === data.data._id ? data.data : u));
      setPortalSecurityModal({ open: false, record: null });
      Swal.fire({ icon: "success", title: "Security settings saved", timer: 1100, showConfirmButton: false });
    } catch (err) {
      if (err?.errorFields) return;
      Swal.fire("Error", err.response?.data?.message || "Could not save security settings", "error");
    } finally {
      setPortalSecuritySaving(false);
    }
  };

  const resetPortalPassword = async () => {
    setPortalSecuritySaving(true);
    try {
      const values = await portalPasswordForm.validateFields();
      await api.patch(`/portal-users/${portalPasswordModal.record._id}/reset-password`, {
        password: values.password,
      });
      setPortalPasswordModal({ open: false, record: null });
      portalPasswordForm.resetFields();
      Swal.fire({ icon: "success", title: "Password reset", timer: 1100, showConfirmButton: false });
    } catch (err) {
      if (err?.errorFields) return;
      Swal.fire("Error", err.response?.data?.message || "Could not reset password", "error");
    } finally {
      setPortalSecuritySaving(false);
    }
  };

  const sendPortalWarning = async () => {
    setPortalSecuritySaving(true);
    try {
      const values = await portalWarningForm.validateFields();
      const { data } = await api.post(`/portal-users/${portalWarningModal.record._id}/security-warning`, values);
      setPortalSecurityUsers((prev) => prev.map((u) => u._id === data.data._id ? data.data : u));
      setPortalWarningModal({ open: false, record: null });
      portalWarningForm.resetFields();
      Swal.fire({ icon: "success", title: "Warning email sent", timer: 1100, showConfirmButton: false });
    } catch (err) {
      if (err?.errorFields) return;
      Swal.fire("Error", err.response?.data?.message || "Could not send warning email", "error");
    } finally {
      setPortalSecuritySaving(false);
    }
  };

  const togglePortalSecurityFlag = async (record, payload) => {
    try {
      const { data } = await api.patch(`/portal-users/${record._id}/security`, payload);
      setPortalSecurityUsers((prev) => prev.map((u) => u._id === data.data._id ? data.data : u));
      Swal.fire({ icon: "success", title: "Account updated", timer: 900, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not update account", "error");
    }
  };

  // ── Manage Access (per-user feature toggles + allowed disposal cells) ──
  const loadPortalAccessCellOptions = async (record) => {
    const ids = Array.isArray(record?.assignedSlf) ? record.assignedSlf : [];
    const names = Array.isArray(record?.assignedSlfName) ? record.assignedSlfName : [];
    if (!ids.length) {
      setPortalAccessCellOptions([]);
      return;
    }
    setPortalAccessCellLoading(true);
    try {
      const results = await Promise.all(
        ids.map((id, idx) => {
          const sid = typeof id === "object" ? id?._id || id?.$oid || id : id;
          const nameParam = names[idx] ? `?slfName=${encodeURIComponent(names[idx])}` : "";
          return api
            .get(`/slf-facilities/portal/${sid}${nameParam}`)
            .then(({ data }) => ({ data, name: names[idx] || data?.lgu || "SLF" }))
            .catch(() => null);
        }),
      );
      const options = [];
      const seen = new Set();
      results.filter(Boolean).forEach(({ data, name }) => {
        const count = Number(data?.numberOfCell || data?.cellStatuses?.length || 0);
        for (let i = 0; i < count; i++) {
          const status = String(data?.cellStatuses?.[i] || "");
          const isOpen = ["Active Cell", "Operational", "Active"].includes(status);
          const submissionAllowed = data?.cellSubmissionAllowed?.[i] !== false;
          if (!isOpen || !submissionAllowed) continue;
          const value = `Cell ${i + 1}`;
          if (seen.has(value)) return;
          seen.add(value);
          const type = data?.cellTypes?.[i] ? ` - ${data.cellTypes[i]}` : "";
          options.push({ label: `${value}${type} (${name})`, value });
        }
      });
      setPortalAccessCellOptions(options);
    } finally {
      setPortalAccessCellLoading(false);
    }
  };

  const openPortalAccessModal = (record) => {
    const access = record.portalAccess || {};
    setPortalAccessModal({ open: true, record });
    portalAccessForm.setFieldsValue({
      canSubmitDisposal: access.canSubmitDisposal !== false,
      canEditBaseline: access.canEditBaseline !== false,
      canUploadExcel: access.canUploadExcel !== false,
      allowedCells: Array.isArray(access.allowedCells) ? access.allowedCells : [],
    });
    setPortalAccessCellOptions([]);
    loadPortalAccessCellOptions(record);
  };

  const savePortalAccess = async () => {
    setPortalSecuritySaving(true);
    try {
      const values = await portalAccessForm.validateFields();
      const { data } = await api.patch(
        `/portal-users/${portalAccessModal.record._id}/access`,
        values,
      );
      setPortalSecurityUsers((prev) => prev.map((u) => (u._id === data.data._id ? data.data : u)));
      setPortalAccessModal({ open: false, record: null });
      Swal.fire({ icon: "success", title: "Access updated", timer: 1100, showConfirmButton: false });
    } catch (err) {
      if (err?.errorFields) return;
      Swal.fire("Error", err.response?.data?.message || "Could not update access", "error");
    } finally {
      setPortalSecuritySaving(false);
    }
  };

  // ── View Submission Record (CRUD of a portal user's raw submissions) ──
  const fetchSubmissionRecords = useCallback(async (user) => {
    if (!user?._id) return;
    setSubmissionRecordsLoading(true);
    try {
      const { data } = await api.get(`/portal-users/${user._id}/submission-history`);
      setSubmissionRecords(Array.isArray(data?.submissions) ? data.submissions : []);
    } catch {
      Swal.fire("Error", "Could not load submission records", "error");
    } finally {
      setSubmissionRecordsLoading(false);
    }
  }, []);

  const openSubmissionRecordModal = (user) => {
    setSubmissionRecordModal({ open: true, user });
    setSubmissionRecords([]);
    fetchSubmissionRecords(user);
  };

  const handleSubmissionRecordEdit = async (record) => {
    const { value: formValues } = await Swal.fire({
      title: `Edit ${record.idNo || "Submission"}`,
      html:
        `<input id="swal-company" class="swal2-input" placeholder="Company / LGU name" value="${(record.lguCompanyName || "").replace(/"/g, "&quot;")}">` +
        `<select id="swal-type" class="swal2-input">` +
        `<option value="LGU" ${record.companyType === "LGU" ? "selected" : ""}>LGU</option>` +
        `<option value="Private" ${record.companyType === "Private" ? "selected" : ""}>Private</option>` +
        `</select>`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Save Changes",
      confirmButtonColor: "#2f54eb",
      preConfirm: () => ({
        lguCompanyName: document.getElementById("swal-company").value.trim(),
        companyType: document.getElementById("swal-type").value,
      }),
    });
    if (!formValues) return;
    try {
      const { data } = await api.patch(`/data-slf/${record._id}/admin-edit`, {
        ...formValues,
        updatedBy: "Developer Settings",
      });
      setSubmissionRecords((prev) =>
        prev.map((r) => (r._id === record._id ? { ...r, ...data } : r)),
      );
      Swal.fire({ icon: "success", title: "Submission updated", timer: 1100, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not update submission", "error");
    }
  };

  const handleSubmissionRecordStatus = async (record, status) => {
    try {
      await api.patch(`/data-slf/${record._id}/status`, { status });
      setSubmissionRecords((prev) =>
        prev.map((r) => (r._id === record._id ? { ...r, status } : r)),
      );
      Swal.fire({ icon: "success", title: `Marked ${status}`, timer: 900, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not update status", "error");
    }
  };

  const handleSubmissionRecordDelete = async (record) => {
    const confirm = await Swal.fire({
      title: `Delete ${record.idNo || "submission"}?`,
      text: "This moves the submission to Deleted Submissions (soft delete).",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#ff4d4f",
    });
    if (!confirm.isConfirmed) return;
    try {
      await api.delete(`/data-slf/${record._id}`);
      setSubmissionRecords((prev) => prev.filter((r) => r._id !== record._id));
      Swal.fire({ icon: "success", title: "Deleted", timer: 800, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not delete submission", "error");
    }
  };

  const filteredPortalSecurityUsers = portalSecurityUsers.filter((user) => {
    const q = portalSecuritySearch.trim().toLowerCase();
    if (!q) return true;
    return [
      user.firstName,
      user.lastName,
      user.username,
      user.email,
      user.companyName,
      Array.isArray(user.assignedSlfName) ? user.assignedSlfName.join(" ") : user.assignedSlfName,
    ].some((value) => String(value || "").toLowerCase().includes(q));
  });

  const writeClientLog = (action) => {
    fetchLogs({ showLoading: true });
  };

  // ── SMTP / Email config handlers ──────────────────────────────────────────
  const handleEmailSave = async (values) => {
    setEmailSaving(true);
    try {
      await api.put("/settings/app/email-config", {
        ...values,
        smtpConfigured: values.smtpProvider !== "none",
        emailMaintenanceMode: !!values.emailMaintenanceMode,
        emailMaintenanceMessage: values.emailMaintenanceMessage || "",
      });
      setEmailMaintenanceActive(!!values.emailMaintenanceMode);
      setEmailStatus(null);
      setEmailStatusMsg("");
      Swal.fire({ icon: "success", title: "Email config saved", text: "Settings applied immediately — no restart required.", timer: 2200, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not save email config", "error");
    } finally {
      setEmailSaving(false);
    }
  };

  const handleEmailTest = async () => {
    setEmailTesting(true);
    setEmailStatus(null);
    setEmailStatusMsg("");
    try {
      const values = emailForm.getFieldsValue();
      const { data } = await api.post("/settings/app/email-test", {
        smtpProvider: values.smtpProvider,
        smtpHost:     values.smtpHost,
        smtpPort:     values.smtpPort,
        smtpUser:     values.smtpUser,
        smtpPass:     values.smtpPass,
        smtpSecure:   values.smtpSecure,
        sendTestTo:   values.sendTestTo || "",
      });
      setEmailStatus("ok");
      setEmailStatusMsg(data.message);
    } catch (err) {
      setEmailStatus("error");
      setEmailStatusMsg(err.response?.data?.message || "Connection test failed");
    } finally {
      setEmailTesting(false);
    }
  };

  const loadDevPortalStatus = async () => {
    try {
      const { data } = await api.get("/dev-portal/status");
      setDevPortalStatus(data);
    } catch {
      setDevPortalStatus(null);
    }
  };

  const loadSlfMask = async () => {
    try {
      const { data } = await api.get("/settings/slf-masking");
      setSlfMask({
        maskSensitiveSlfValues: !!data.maskSensitiveSlfValues,
        updatedAt: data.updatedAt || null,
        audit: Array.isArray(data.audit) ? data.audit : [],
      });
    } catch {
      /* leave defaults */
    }
  };

  const handleToggleSlfMask = async (checked) => {
    setSlfMaskSaving(true);
    try {
      await api.put("/settings/slf-masking", { maskSensitiveSlfValues: checked });
      await loadSlfMask();
      Swal.fire({
        icon: "success",
        title: checked ? "Sensitive values masked" : "Sensitive values visible",
        text: checked
          ? "SLF Portal sensitive values now render as ***** for all portal users."
          : "Authorized SLF Portal users can now see real values.",
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not update masking.", "error");
    } finally {
      setSlfMaskSaving(false);
    }
  };

  const handleSetDevPin = async (values) => {
    setDevPinSaving(true);
    try {
      await api.post("/dev-portal/pin", {
        pin: values.pin,
        currentPassword: values.currentPassword,
      });
      devPinForm.resetFields();
      await loadDevPortalStatus();
      Swal.fire("Saved", "Dev Portal PIN updated.", "success");
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not update PIN.", "error");
    } finally {
      setDevPinSaving(false);
    }
  };

  const handleRegenerateDevPin = async () => {
    const confirm = await Swal.fire({
      icon: "warning",
      title: "Generate a new PIN?",
      text: "A new PIN will be emailed to your developer email. The current PIN will stop working.",
      showCancelButton: true,
      confirmButtonText: "Generate & Email",
    });
    if (!confirm.isConfirmed) return;
    setDevPinRegenerating(true);
    try {
      const { data } = await api.post("/dev-portal/regenerate-pin");
      await loadDevPortalStatus();
      Swal.fire("PIN Sent", data.message || "A new PIN was emailed to you.", "success");
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not regenerate PIN.", "error");
    } finally {
      setDevPinRegenerating(false);
    }
  };

  const handleDriveSave = async () => {
    setDriveSaving(true);
    try {
      await api.put("/settings/app/drive-config", {
        driveMaintenanceMode: driveMaintenance,
        driveMaintenanceMessage: driveMaintenanceMsg,
      });
      Swal.fire({
        icon: "success",
        title: driveMaintenance ? "Drive Maintenance Mode Enabled" : "Drive Maintenance Mode Disabled",
        text: driveMaintenance
          ? "All file uploads are now blocked. Data entry and Excel imports are unaffected."
          : "Drive access is restored. File uploads are now allowed.",
        timer: 2500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not save Drive config", "error");
    } finally {
      setDriveSaving(false);
    }
  };

  const handleDriveTest = async () => {
    setDriveTesting(true);
    setDriveStatus(null);
    setDriveStatusMsg("");
    setDriveTestResult(null);
    try {
      const { data } = await api.post("/settings/app/drive-test");
      setDriveStatus("ok");
      setDriveStatusMsg(data.message || "Google Drive connection verified.");
      setDriveTestResult(data.data || null);
    } catch (err) {
      setDriveStatus("error");
      setDriveStatusMsg(err.response?.data?.message || "Google Drive test failed");
      setDriveVerified(false);
    } finally {
      setDriveTesting(false);
    }
  };

  const handleTestUpload = async () => {
    setTestUploading(true);
    setTestUploadResults(null);
    try {
      const { data } = await api.post("/settings/app/drive-test-upload", {
        fileType: testFileType,
        keep: testKeep,
      });
      setTestUploadResults(data);
      if (data.ok) setDriveVerified(true);
    } catch (err) {
      setTestUploadResults({
        ok: false,
        message: err.response?.data?.message || "Test upload failed",
        results: [],
      });
      setDriveVerified(false);
    } finally {
      setTestUploading(false);
    }
  };

  const moveToDummy = async (user) => {
    try {
      await api.patch(`/dummy-data/portal-users/${user._id}/mark`, { isDummy: true });
      setPortalSecurityUsers((prev) => prev.filter((u) => u._id !== user._id));
      Swal.fire({
        icon: "success",
        title: "Moved to Dummy Data",
        text: `${user.firstName} ${user.lastName} has been moved to Dummy Data Configuration.`,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", err.response?.data?.message || "Could not move user", "error");
    }
  };

  // ── Dashboard Tab Visibility ──
  const handleDashTabChange = (tabKey, field, value) => {
    setDashboardTabs(prev => ({
      ...prev,
      [tabKey]: { ...(prev[tabKey] || { visible: true, maintenance: false, maintenanceMessage: "" }), [field]: value },
    }));
  };

  const saveDashboardTabs = async () => {
    setDashSaving(true);
    try {
      await api.put("/settings/app", { dashboardTabs });
      Swal.fire({ icon: "success", title: "Dashboard settings saved", timer: 1000, showConfirmButton: false });
    } catch {
      Swal.fire("Error", "Could not save dashboard settings", "error");
    } finally {
      setDashSaving(false);
    }
  };

  // ── Non-operational SLF visibility ────────────────────────────────────────
  //
  // The list is fetched through an endpoint that deliberately sees THROUGH the
  // rule it configures (bypassSlfVisibility server-side): this is the one screen
  // that must show what is being hidden, or switching the rule on would hide the
  // means of reviewing and undoing it.
  const [nonOpSlf, setNonOpSlf] = useState({ enabled: false, facilities: [] });
  const [nonOpLoading, setNonOpLoading] = useState(false);
  const [nonOpSaving, setNonOpSaving] = useState(false);

  const fetchNonOperationalSlf = async () => {
    setNonOpLoading(true);
    try {
      const { data } = await api.get("/settings/app/non-operational-slf");
      setNonOpSlf({
        enabled: !!data?.enabled,
        facilities: Array.isArray(data?.facilities) ? data.facilities : [],
      });
    } catch {
      Swal.fire("Error", "Could not load the non-operational SLF list", "error");
    } finally {
      setNonOpLoading(false);
    }
  };

  const saveNonOperationalSlf = async (patch) => {
    setNonOpSaving(true);
    try {
      await api.put("/settings/app", patch);
      await fetchNonOperationalSlf();
    } catch {
      Swal.fire("Error", "Could not update the non-operational SLF setting", "error");
      await fetchNonOperationalSlf();
    } finally {
      setNonOpSaving(false);
    }
  };

  const toggleNonOperationalHiding = async (checked) => {
    const hidden = nonOpSlf.facilities.filter((f) => !f.alwaysVisible);
    const records = hidden.reduce((sum, f) => sum + (f.recordCount || 0), 0);
    if (checked && records > 0) {
      // Naming the cost before it is paid: this removes real records from the
      // lists admins reconcile against, and the count is the only honest way to
      // say how much.
      const confirmed = await Swal.fire({
        icon: "warning",
        title: "Hide non-operational SLF data?",
        html:
          `<p>This hides <b>${records.toLocaleString()} record(s)</b> from <b>${hidden.length} facility(ies)</b> ` +
          "across every Portal Submissions tab — baselines, submissions, summaries, reports and cell placements.</p>" +
          "<p>Nothing is deleted. Turning this off restores them, and any facility can be kept visible individually below.</p>",
        showCancelButton: true,
        confirmButtonText: "Hide them",
        confirmButtonColor: "#faad14",
      });
      if (!confirmed.isConfirmed) return;
    }
    setNonOpSlf((prev) => ({ ...prev, enabled: checked }));
    await saveNonOperationalSlf({ hideNonOperationalSlfEnabled: checked });
  };

  const toggleNonOperationalException = async (facilityId, alwaysVisible) => {
    const current = nonOpSlf.facilities
      .filter((f) => (String(f._id) === String(facilityId) ? alwaysVisible : f.alwaysVisible))
      .map((f) => f._id);
    await saveNonOperationalSlf({ nonOperationalSlfExceptions: current });
  };

  const saveVeraDevMode = async (checked) => {
    setVeraDevMode(checked);
    setVeraDevModeSaving(true);
    try {
      await api.put("/settings/app", { veraDeveloperMode: checked });
      Swal.fire({ icon: "success", title: `VERA Developer Mode ${checked ? "enabled" : "disabled"}`, timer: 1000, showConfirmButton: false });
    } catch {
      setVeraDevMode(!checked); // revert on failure
      Swal.fire("Error", "Could not update VERA Developer Mode", "error");
    } finally {
      setVeraDevModeSaving(false);
    }
  };

  const handleSave = async (values) => {
    setSaving(true);
    try {
      // The announcement fields are derived server-side from the active
      // announcement (Portal Announcements manager). Sending them from here —
      // as null, since no field on this form holds them — is what wiped the
      // active announcement's end date and kept an expired one on the login page.
      const payload = { ...values };
      Object.keys(payload).forEach((k) => {
        if (k.startsWith("portalAnnouncement")) delete payload[k];
      });
      const { data } = await api.put("/settings/app", payload);
      setSettings(data.data);
      form.setFieldsValue({
        ...data.data,
        portalAnnouncementType: data.data.portalAnnouncementType || "info",
        portalAnnouncementShowOnLogin:
          data.data.portalAnnouncementShowOnLogin !== false,
        portalAnnouncementShowInPortal:
          data.data.portalAnnouncementShowInPortal !== false,
        portalAnnouncementDismissible:
          data.data.portalAnnouncementDismissible !== false,
        portalAnnouncementStartAt: data.data.portalAnnouncementStartAt
          ? dayjs(data.data.portalAnnouncementStartAt)
          : null,
        portalAnnouncementEndAt: data.data.portalAnnouncementEndAt
          ? dayjs(data.data.portalAnnouncementEndAt)
          : null,
      });
      if (onSettingsSaved) onSettingsSaved(data.data);
      // Invalidate ALL data caches so every page re-fetches fresh data
      // with the updated year-visibility settings applied.
      secureStorage.invalidateAllDataCaches();
      writeClientLog("settings.update");      Swal.fire({
        icon: "success",
        title: "Settings Saved",
        timer: 1200,
        showConfirmButton: false,
      });
    } catch {
      Swal.fire("Error", "Could not save settings", "error");
    } finally {
      setSaving(false);
    }
  };


  // Panes that fetch lazily on first visit — unchanged behaviour, just moved off
  // the old flat <Tabs onChange> now that the leaf tabs live one level down.
  const handleLeafChange = (key) => {
    setActiveLeaf(key);
    if (key === "portal-security" && portalSecurityUsers.length === 0) fetchPortalSecurityUsers();
    if (key === "deleted-submissions" && deletedEntries.length === 0) fetchDeletedEntries();
    if (key === "deleted-slf-data" && deletedSlfEntries.length === 0) fetchDeletedSlfEntries();
    if (key === "non-operational-slf" && nonOpSlf.facilities.length === 0) fetchNonOperationalSlf();
  };

  // Which leaf keys actually rendered this pass (some are developer-gated).
  // Populated by buildGroupedItems during render, read by handleGroupChange on click.
  const renderedLeafKeys = new Set();

  // Selecting a GROUP opens its first available leaf.
  const handleGroupChange = (groupKey) => {
    const group = TAB_GROUPS.find((g) => g.key === groupKey);
    const first = group?.tabs.find((leaf) => renderedLeafKeys.has(leaf));
    if (first) handleLeafChange(first);
  };

  // Takes the flat leaf-tab array (defined inline below, unchanged) and nests it
  // under TAB_GROUPS: each group tab renders an inner <Tabs> holding only its own
  // leaves. Tab CONTENT is never duplicated — every leaf is placed exactly once,
  // and a leaf missing from TAB_GROUPS still shows up (under the first group)
  // rather than silently disappearing.
  const buildGroupedItems = (leafItems) => {
    const byKey = new Map(leafItems.map((item) => [item.key, item]));
    leafItems.forEach((item) => renderedLeafKeys.add(item.key));

    const placed = new Set();
    const groups = TAB_GROUPS.map((group) => {
      const children = group.tabs.map((leaf) => byKey.get(leaf)).filter(Boolean);
      children.forEach((child) => placed.add(child.key));
      return { group, children };
    });

    // Safety net: a newly added leaf that nobody assigned to a group.
    const orphans = leafItems.filter((item) => !placed.has(item.key));
    if (orphans.length) groups[0].children.push(...orphans);

    return groups
      .filter(({ children }) => children.length > 0)
      .map(({ group, children }) => ({
        key: group.key,
        // Icons stay on the PRIMARY (group) nav…
        label: (
          <span>
            {group.icon} {menuCollapsed ? "" : group.label}
          </span>
        ),
        children: (
          <Tabs
            size="small"
            className="app-settings-subtabs"
            activeKey={children.some((c) => c.key === activeLeaf) ? activeLeaf : children[0].key}
            onChange={handleLeafChange}
            // …and are stripped from the second-level subtabs, to cut the visual
            // clutter of nested icon rows. Only the icon is dropped — the tab
            // name, key, pane and active state are untouched.
            items={children.map((child) => ({ ...child, label: stripLabelIcon(child.label) }))}
            style={{ marginTop: -8 }}
          />
        ),
      }));
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div>
      <style>
        {`
          .developer-settings-tabs .ant-tabs-tab {
            font-size: 11px;
            padding: 5px 8px;
            margin: 1px 0 !important;
            line-height: 1.25;
          }
          .developer-settings-tabs .ant-tabs-tab + .ant-tabs-tab {
            margin-top: 2px !important;
          }
          .developer-settings-tabs .ant-tabs-tab .anticon {
            font-size: 12px;
            margin-right: 6px;
          }
          .developer-settings-tabs .ant-tabs-tab-btn {
            font-weight: 500;
          }

          /* ── Nested (second-level) subtabs ──────────────────────────────────
             The rules above target the VERTICAL left-hand group menu, but they
             also match these nested horizontal subtabs, which inherited
             "margin: 1px 0" — i.e. zero HORIZONTAL margin — leaving the labels
             jammed together. Spacing is restored with a gap on the flex nav list
             (one parent property) rather than margins on each tab. */
          .developer-settings-tabs .app-settings-subtabs .ant-tabs-nav-list {
            gap: 10px;
            row-gap: 4px;
          }
          .developer-settings-tabs .app-settings-subtabs .ant-tabs-tab {
            font-size: 12px;
            padding: 6px 4px !important;
            margin: 0 !important;   /* the gap above owns the spacing now */
            line-height: 1.4;
          }
          .developer-settings-tabs .app-settings-subtabs .ant-tabs-nav {
            margin-bottom: 12px;
          }
          /* Tablet/mobile: tighten the gap so more subtabs stay reachable before
             antd's overflow control kicks in. Wrapping/overflow behaviour itself
             is left to antd — unchanged. */
          @media (max-width: 768px) {
            .developer-settings-tabs .app-settings-subtabs .ant-tabs-nav-list {
              gap: 6px;
            }
            .developer-settings-tabs .app-settings-subtabs .ant-tabs-tab {
              padding: 5px 2px !important;
            }
          }

          /* Collapsed left menu: keep icons, hide label text.
             Scoped with "> .ant-tabs-nav" so it hits ONLY the outer group menu.
             Unscoped, these also matched the nested subtabs — and since those no
             longer carry icons, collapsing the menu would have blanked their
             labels to font-size 0, leaving empty subtabs. */
          .developer-settings-tabs.dev-collapsed > .ant-tabs-nav .ant-tabs-tab-btn {
            font-size: 0 !important;
          }
          .developer-settings-tabs.dev-collapsed > .ant-tabs-nav .ant-tabs-tab .anticon {
            font-size: 16px !important;
            margin-right: 0 !important;
          }
          .developer-settings-tabs.dev-collapsed > .ant-tabs-nav .ant-tabs-tab {
            justify-content: center;
            padding: 8px 0 !important;
          }
          @media (max-width: 576px) {
            .developer-settings-tabs > .ant-tabs-nav { width: 100% !important; }
          }
        `}
      </style>
      <Tabs
        activeKey={activeGroup}
        size="small"
        tabPosition="left"
        className={`developer-settings-tabs${menuCollapsed ? " dev-collapsed" : ""}`}
        style={{
          marginTop: 8,
          minHeight: 620,
          background: isDark ? "#141414" : "#fff",
          border: isDark ? "1px solid #303030" : "1px solid #f0f0f0",
          borderRadius: 10,
          padding: 12,
        }}
        tabBarStyle={{
          width: menuCollapsed ? 52 : 210,
          fontSize: 11,
          paddingRight: menuCollapsed ? 0 : 8,
          transition: "width 0.2s ease",
          borderRight: isDark ? "1px solid #303030" : "1px solid #f0f0f0",
        }}
        tabBarExtraContent={{
          left: (
            <div style={{ padding: "4px 4px 8px", textAlign: "center" }}>
              <Tooltip title={menuCollapsed ? "Expand menu" : "Collapse menu"} placement="right">
                <Button
                  size="small"
                  type="text"
                  icon={menuCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                  onClick={() => setMenuCollapsed((v) => !v)}
                  style={{ width: menuCollapsed ? 36 : "100%", fontSize: 12 }}
                />
              </Tooltip>
            </div>
          ),
        }}
        onChange={handleGroupChange}
        items={buildGroupedItems([
          {
            key: "general",
            label: <span><GlobalOutlined /> General</span>,
            children: (
              <Form form={form} layout="vertical" onFinish={handleSave} initialValues={settings}>
                {/* General Settings */}
                <Card
                  style={{ marginTop: 0, borderRadius: 10 }}
                  title={
                    <Space>
                      <GlobalOutlined style={{ color: "#4096ff" }} />
                      <Text strong>General Settings</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="appName" label="Application Name">
                        <Input placeholder="EMBR3 ESWMP" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="appDescription" label="Application Description">
                        <Input placeholder="Ecological Solid Waste Management Pipeline" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Theme & Appearance */}
                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <BgColorsOutlined style={{ color: "#4096ff" }} />
                      <Text strong>Theme &amp; Appearance</Text>
                    </Space>
                  }
                >
                  <ThemeColorTemplates form={form} />
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={8}>
                      <Form.Item name="theme" label="Admin Theme">
                        <Select>
                          <Option value="light">Light Mode</Option>
                          <Option value="dark">Dark Mode</Option>
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="primaryColor" label="Primary Color">
                        <Input type="color" style={{ width: 80, height: 36, padding: 2, cursor: "pointer" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="sidebarStyle" label="Sidebar Style">
                        <Select>
                          <Option value="gradient">Gradient</Option>
                          <Option value="solid">Solid</Option>
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>

                  <Divider titlePlacement="left" style={{ fontSize: 13 }}>Sider</Divider>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={8}>
                      <Form.Item name="siderColor" label="Sider Color (Light)">
                        <Input type="color" style={{ width: 80, height: 36, padding: 2, cursor: "pointer" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="siderColorDark" label="Sider Color (Dark)">
                        <Input type="color" style={{ width: 80, height: 36, padding: 2, cursor: "pointer" }} />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Divider titlePlacement="left" style={{ fontSize: 13 }}>Header</Divider>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={8}>
                      <Form.Item name="headerColor" label="Header Color (Light)">
                        <Input type="color" style={{ width: 80, height: 36, padding: 2, cursor: "pointer" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="headerColorDark" label="Header Color (Dark)">
                        <Input type="color" style={{ width: 80, height: 36, padding: 2, cursor: "pointer" }} />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Divider titlePlacement="left" style={{ fontSize: 13 }}>Holiday Decorations</Divider>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={8}>
                      <Form.Item
                        name="holidayDecorEnabled"
                        label="Christmas decorations"
                        valuePropName="checked"
                        extra="Snow in the sidebar and parols in the header, on both the admin side and the SLF Portal. Shows only from Dec 1 to Jan 6."
                      >
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <HistoryOutlined style={{ color: "#fa8c16" }} />
                      <Text strong>Historical Data Visibility</Text>
                    </Space>
                  }
                >
                  <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                    Hide records on the whole system using either a cutoff year, specific years, or both.
                    Hidden records are excluded from dashboards, lists, and portal views across the entire app.
                    Clear all values to make all records visible again.
                  </Text>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="hideHistoricalRecordsEnabled" label="Hide Historical Records" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="hideRecordsBeforeOrEqualYear" label="Hide records for year <=">
                        <InputNumber min={1900} max={3000} style={{ width: "100%" }} placeholder="e.g. 2025" />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Form.Item name="hiddenRecordYears" label="Hide specific years (multiple)">
                        <Select
                          mode="multiple"
                          allowClear
                          placeholder="Select year(s) to hide, e.g. 2022, 2024"
                          options={historicalYearOptions}
                          optionFilterProp="label"
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <div style={{ marginTop: 24, textAlign: "right" }}>
                  <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />} size="large"
                    style={{ borderRadius: 8, fontWeight: 600, paddingLeft: 32, paddingRight: 32 }}>
                    Save Settings
                  </Button>
                </div>
              </Form>
            ),
          },
          {
            key: "volume-analysis",
            label: <span><DatabaseOutlined /> Volume Analysis</span>,
            children: (
              <Form form={form} layout="vertical" onFinish={handleSave} initialValues={settings}>
                <Card
                  style={{ marginTop: 0, borderRadius: 10 }}
                  title={
                    <Space>
                      <DatabaseOutlined style={{ color: "#52c41a" }} />
                      <Text strong>Baseline & Submission Volume Analysis</Text>
                    </Space>
                  }
                >
                  <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                    Control how portal submission volumes are counted against SLF cells when baseline data was encoded after earlier disposal dates.
                  </Text>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="excludePreBaselineDisposalFromCellFill" label="Exclude pre-baseline disposal from cell fill" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="preBaselineDisposalDetectorEnabled" label="Enable detector badges" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="truckCapacityAllowancePercent"
                        label="Truck Capacity Allowance (%)"
                        tooltip="Maximum percentage a truck's actual waste volume may exceed its stated capacity before a portal submission is blocked. Example: capacity 10 + 10% = max 11. Default 10%."
                      >
                        <InputNumber min={0} max={100} step={1} style={{ width: "100%" }} placeholder="10" addonAfter="%" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <div style={{ marginTop: 24, textAlign: "right" }}>
                  <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />} size="large"
                    style={{ borderRadius: 8, fontWeight: 600, paddingLeft: 32, paddingRight: 32 }}>
                    Save Settings
                  </Button>
                </div>
              </Form>
            ),
          },
          {
            key: "portal-email",
            label: <span><MailOutlined /> Portal &amp; Email</span>,
            children: (
              <>
              <Form form={form} layout="vertical" onFinish={handleSave} initialValues={settings}>
                {/* Portal Settings */}
                <Card
                  style={{ marginTop: 0, borderRadius: 10 }}
                  title={
                    <Space>
                      <SettingOutlined style={{ color: "#4096ff" }} />
                      <Text strong>Portal Settings</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="portalTitle" label="Portal Title">
                        <Input placeholder="SLF Generators Portal" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="portalEnabled" label="Portal Enabled" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24}>
                      <Form.Item name="portalSubtitle" label="Portal Subtitle">
                        <TextArea rows={2} placeholder="Portal subtitle text" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="requireEmailOnSubmit" label="Require Email on Submit" valuePropName="checked">
                        <Switch checkedChildren="Yes" unCheckedChildren="No" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Portal Maintenance */}
                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <ToolOutlined style={{ color: "#fa8c16" }} />
                      <Text strong>Portal Maintenance</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="portalMaintenanceMode" label="Maintenance Mode" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="portalMaintenanceReason" label="Maintenance Reason">
                        <Select placeholder="Select reason" allowClear options={[
                          { label: "Scheduled Maintenance", value: "scheduled" },
                          { label: "Emergency Maintenance", value: "emergency" },
                          { label: "System Upgrade", value: "upgrade" },
                          { label: "Database Migration", value: "migration" },
                          { label: "Security Update", value: "security" },
                          { label: "Other", value: "other" },
                        ]} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24}>
                      <Form.Item name="portalMaintenanceMessage" label="Maintenance Message">
                        <TextArea rows={2} placeholder="The portal is currently under maintenance. Please try again later." />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Email Settings */}
                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <MailOutlined style={{ color: "#4096ff" }} />
                      <Text strong>Email Settings</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="emailNotificationsEnabled" label="Email Notifications" valuePropName="checked">
                        <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="emailFrom" label="From Email Address">
                        <Input placeholder="noreply@yourdomain.com" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <div style={{ marginTop: 24, textAlign: "right" }}>
                  <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />} size="large"
                    style={{ borderRadius: 8, fontWeight: 600, paddingLeft: 32, paddingRight: 32 }}>
                    Save Settings
                  </Button>
                </div>
              </Form>

              {/* ── SMTP / Email Transport Configuration ── */}
              <Form form={emailForm} layout="vertical" onFinish={handleEmailSave} style={{ marginTop: 24 }}>
                <Card
                  style={{ borderRadius: 10 }}
                  title={
                    <Space>
                      <ApiOutlined style={{ color: "#fa8c16" }} />
                      <Text strong>Email / SMTP Transport</Text>
                      {emailStatus === "ok" && <Tag color="success" icon={<CheckCircleOutlined />}>Connected</Tag>}
                      {emailStatus === "error" && <Tag color="error" icon={<CloseCircleOutlined />}>Failed</Tag>}
                    </Space>
                  }
                >
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16, borderRadius: 8 }}
                    message="Configure the mail transport used for portal emails."
                    description={
                      <span>
                        Your <code>.env</code> is configured with a Gmail account (<code>embreswmp@gmail.com</code>).
                        Gmail requires either an <strong>App Password</strong> (needs 2FA enabled) or
                        <strong> OAuth2</strong> (needs the OAuth client re-enabled in Cloud Console).
                        Alternatively, switch to <strong>Generic SMTP</strong> with any other provider.
                        All changes are saved to the database — no server restart needed.
                      </span>
                    }
                  />
                  {emailMaintenanceActive && (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 16, borderRadius: 8 }}
                      message="Email Maintenance Mode is ACTIVE"
                      description="All email sends are currently silently skipped. Portal registrations, approvals, acknowledgements, and reset-password emails will NOT be delivered until maintenance mode is turned OFF and settings are saved."
                      action={
                        <Button
                          size="small"
                          danger
                          onClick={() => {
                            emailForm.setFieldsValue({ emailMaintenanceMode: false });
                            setEmailMaintenanceActive(false);
                          }}
                        >
                          Turn Off
                        </Button>
                      }
                    />
                  )}

                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="smtpProvider" label="Mail Provider">
                        <Select
                          onChange={(v) => {
                            if (v === "gmail-apppw") {
                              emailForm.setFieldsValue({ smtpHost: "smtp.gmail.com", smtpPort: 587, smtpSecure: false });
                              setSmtpProvider("gmail-apppw");
                            } else if (v === "gmail-oauth2") {
                              setSmtpProvider("gmail-oauth2");
                            } else if (v === "smtp") {
                              setSmtpProvider("smtp");
                            } else if (v === "outlook") {
                              emailForm.setFieldsValue({ smtpHost: "smtp.office365.com", smtpPort: 587, smtpSecure: false, smtpProvider: "smtp" });
                              setSmtpProvider("smtp");
                            } else if (v === "yahoo") {
                              emailForm.setFieldsValue({ smtpHost: "smtp.mail.yahoo.com", smtpPort: 587, smtpSecure: false, smtpProvider: "smtp" });
                              setSmtpProvider("smtp");
                            } else {
                              setSmtpProvider(v);
                            }
                          }}
                          options={[
                            { label: "Gmail — App Password", value: "gmail-apppw" },
                            { label: "Gmail — OAuth2", value: "gmail-oauth2" },
                            { label: "Generic SMTP (any provider)", value: "smtp" },
                            { label: "—— Quick presets ——", value: "divider", disabled: true },
                            { label: "Outlook / Hotmail (smtp.office365.com)", value: "outlook" },
                            { label: "Yahoo Mail (smtp.mail.yahoo.com)", value: "yahoo" },
                            { label: "None (disable email)", value: "none" },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="emailNotificationsEnabled" label="Email Notifications" valuePropName="checked">
                        <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item
                        name="emailMaintenanceMode"
                        label={<span style={{ color: "#cf1322" }}>Maintenance Mode</span>}
                        valuePropName="checked"
                        tooltip="When ON, all email sends are silently skipped. No emails go out until this is turned off."
                      >
                        <Switch
                          checkedChildren="ON"
                          unCheckedChildren="OFF"
                          style={{ backgroundColor: emailForm.getFieldValue?.("emailMaintenanceMode") ? "#cf1322" : undefined }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  {smtpProvider !== "none" && smtpProvider !== "gmail-oauth2" && (
                    <>
                      <Row gutter={[16, 0]}>
                        <Col xs={24} md={14}>
                          <Form.Item
                            name="smtpHost"
                            label="SMTP Host"
                            rules={[{ required: smtpProvider !== "none", message: "Enter SMTP host" }]}
                          >
                            <Input placeholder="smtp.gmail.com" prefix={<ApiOutlined />} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={6}>
                          <Form.Item name="smtpPort" label="Port" rules={[{ required: true }]}>
                            <InputNumber min={1} max={65535} style={{ width: "100%" }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={4}>
                          <Form.Item name="smtpSecure" label="SSL (port 465)" valuePropName="checked">
                            <Switch checkedChildren="SSL" unCheckedChildren="TLS" />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={[16, 0]}>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="smtpUser"
                            label="Username / Email"
                            rules={[{ required: smtpProvider !== "none", message: "Enter username" }]}
                          >
                            <Input placeholder="embreswmp@gmail.com" prefix={<MailOutlined />} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="smtpPass"
                            label="Password / App Password"
                            rules={[{ required: false }]}
                          >
                            <Input.Password placeholder="Leave as-is to keep existing password" />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={[16, 0]}>
                        <Col xs={24} md={12}>
                          <Form.Item name="smtpFrom" label="From Address (optional)">
                            <Input placeholder="EMBR3 ESWMP <embreswmp@gmail.com>" prefix={<MailOutlined />} />
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  )}

                  <Form.Item
                    noStyle
                    shouldUpdate={(prev, cur) => prev.emailMaintenanceMode !== cur.emailMaintenanceMode}
                  >
                    {({ getFieldValue }) => getFieldValue("emailMaintenanceMode") && (
                      <Form.Item
                        name="emailMaintenanceMessage"
                        label="Maintenance Message"
                        tooltip="Shown in server logs when a send is skipped. Not user-facing."
                      >
                        <Input.TextArea rows={2} placeholder="Email notifications are temporarily disabled for maintenance." />
                      </Form.Item>
                    )}
                  </Form.Item>

                  {smtpProvider === "gmail-oauth2" && (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 12, borderRadius: 8 }}
                      message="Gmail OAuth2 requires the OAuth client to be enabled in Google Cloud Console."
                      description={
                        <span>
                          1. Re-enable the client at <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">console.cloud.google.com/apis/credentials</a><br />
                          2. Run <code>node utils/generateGmailToken.js</code> from the server directory.<br />
                          3. Set the resulting <code>GMAIL_REFRESH_TOKEN</code> in <code>server/.env</code>.
                        </span>
                      }
                    />
                  )}

                  {emailStatusMsg && (
                    <Alert
                      type={emailStatus === "ok" ? "success" : "error"}
                      showIcon
                      style={{ marginBottom: 12, borderRadius: 8 }}
                      message={emailStatusMsg}
                    />
                  )}

                  {/* Test Email row */}
                  <Row gutter={[12, 0]} align="bottom" style={{ marginTop: 8 }}>
                    <Col xs={24} md={14}>
                      <Form.Item name="sendTestTo" label="Send Test Email To (optional)">
                        <Input placeholder="admin@example.com" prefix={<SendOutlined />} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={10}>
                      <Form.Item label=" ">
                        <Space wrap>
                          <Button
                            icon={<ApiOutlined />}
                            onClick={handleEmailTest}
                            loading={emailTesting}
                            disabled={smtpProvider === "none" || smtpProvider === "gmail-oauth2"}
                          >
                            Test Connection
                          </Button>
                          <Button
                            type="primary"
                            htmlType="submit"
                            loading={emailSaving}
                            icon={<SaveOutlined />}
                          >
                            Save Email Config
                          </Button>
                        </Space>
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              </Form>

              <Card
                style={{ marginTop: 16, borderRadius: 10 }}
                title={
                  <Space>
                    <DatabaseOutlined style={{ color: "#13a8a8" }} />
                    <Text strong>Google Drive Access</Text>
                    {driveMaintenance
                      ? <Tag color="error">Maintenance ON — Uploads Blocked</Tag>
                      : driveStatus === "ok" ? <Tag color="success" icon={<CheckCircleOutlined />}>Connected</Tag>
                      : driveStatus === "error" ? <Tag color="error" icon={<CloseCircleOutlined />}>Failed</Tag>
                      : null}
                  </Space>
                }
              >
                {driveMaintenance && (
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 16, borderRadius: 8 }}
                    message="Drive Maintenance Mode is ACTIVE"
                    description="All file uploads (documents, images, hauler LOI) are blocked. Data entry and Excel imports continue to work normally. Turn this off once your Drive account is restored."
                  />
                )}

                {driveConfig && !driveConfig.ok && (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16, borderRadius: 8 }}
                    message="Google Drive configuration is incomplete"
                    description={
                      <div>
                        <div>Uploads will fall back to local storage until these environment variables are set in <code>server/.env</code>:</div>
                        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                          {(driveConfig.missing || []).map((m) => (
                            <li key={m}><code>{m}</code></li>
                          ))}
                        </ul>
                      </div>
                    }
                  />
                )}
                {driveVerified && (
                  <Alert
                    type="success"
                    showIcon
                    icon={<CheckCircleOutlined />}
                    style={{ marginBottom: 16, borderRadius: 8 }}
                    message="Google Drive is connected and all folders are writable."
                  />
                )}

                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 8 }}
                  message="Enable maintenance mode while Google Drive credentials are unavailable."
                  description="When ON, all upload endpoints return 503. All existing files remain accessible (read-only). The Excel/CSV data import in the portal is unaffected."
                />

                <Row gutter={[16, 12]} align="middle" style={{ marginBottom: 12 }}>
                  <Col xs={24} md={8}>
                    <Space direction="vertical" size={2}>
                      <Text strong>Drive Maintenance Mode</Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>Blocks all Drive-based file uploads</Text>
                    </Space>
                  </Col>
                  <Col xs={24} md={4}>
                    <Switch
                      checked={driveMaintenance}
                      onChange={setDriveMaintenance}
                      checkedChildren="ON"
                      unCheckedChildren="OFF"
                      style={{ backgroundColor: driveMaintenance ? "#cf1322" : undefined }}
                    />
                  </Col>
                </Row>

                {driveMaintenance && (
                  <div style={{ marginBottom: 12 }}>
                    <Text style={{ fontSize: 12, display: "block", marginBottom: 4 }}>Message shown when upload is blocked</Text>
                    <Input.TextArea
                      rows={2}
                      value={driveMaintenanceMsg}
                      onChange={(e) => setDriveMaintenanceMsg(e.target.value)}
                      placeholder="Google Drive is temporarily unavailable. File uploads are disabled."
                    />
                  </div>
                )}

                {driveStatusMsg && (
                  <Alert
                    type={driveStatus === "ok" ? "success" : "error"}
                    showIcon
                    style={{ marginBottom: 12, borderRadius: 8 }}
                    message={driveStatusMsg}
                  />
                )}

                {driveTestResult?.folders?.length > 0 && (
                  <Descriptions bordered size="small" column={1} style={{ marginBottom: 12 }}>
                    <Descriptions.Item label="Auth Client">
                      {driveTestResult.client}
                    </Descriptions.Item>
                    {driveTestResult.folders.map((folder) => (
                      <Descriptions.Item key={folder.key} label={folder.key}>
                        <Space direction="vertical" size={0}>
                          <Text strong>{folder.name}</Text>
                          <Text type="secondary" style={{ fontSize: 12 }}>{folder.id}</Text>
                          <Tag color={folder.writable ? "success" : "warning"} style={{ width: "fit-content" }}>
                            {folder.writable ? "Writable" : "Read-only"}
                          </Tag>
                        </Space>
                      </Descriptions.Item>
                    ))}
                  </Descriptions>
                )}

                <Space wrap>
                  <Button
                    icon={<DatabaseOutlined />}
                    onClick={handleDriveTest}
                    loading={driveTesting}
                    disabled={driveMaintenance}
                  >
                    Test Drive Access
                  </Button>
                  {isDeveloper && (
                    <Button
                      icon={<UploadOutlined />}
                      onClick={() => { setTestUploadResults(null); setTestUploadModal({ open: true }); }}
                      disabled={driveMaintenance}
                    >
                      Test Upload
                    </Button>
                  )}
                  <Button
                    type="primary"
                    danger={driveMaintenance}
                    icon={<SaveOutlined />}
                    loading={driveSaving}
                    onClick={handleDriveSave}
                  >
                    {driveMaintenance ? "Save & Block Uploads" : "Save Drive Config"}
                  </Button>
                </Space>
              </Card>
              </>
            ),
          },
          {
            key: "announcements",
            label: <span><NotificationOutlined /> Announcements</span>,
            children: <AnnouncementManager onChanged={fetchSettings} />,
          },
          {
            key: "dev-portal-credential",
            label: <span><SafetyCertificateOutlined /> Dev Portal Credential</span>,
            children: (
              <>
              <Card
                style={{ marginTop: 0, marginBottom: 16, borderRadius: 10 }}
                title={
                  <Space>
                    <EyeInvisibleOutlined style={{ color: "#722ed1" }} />
                    <Text strong>SLF Portal Sensitive-Value Masking</Text>
                    <Tag color={slfMask.maskSensitiveSlfValues ? "volcano" : "green"}>
                      {slfMask.maskSensitiveSlfValues ? "Masked (*****)" : "Visible"}
                    </Tag>
                  </Space>
                }
              >
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="Global privacy toggle for the SLF Portal"
                  description={
                    <span>
                      When enabled, sensitive SLF Portal values (waste volumes &amp; tonnage,
                      cell capacity &amp; fill, contact / account identifiers, and any financial
                      figures) render as <b>*****</b> everywhere in the portal — cards, tables,
                      tooltips, charts, calendar, print and export. Labels, units, statuses and
                      workflow dates are never masked. The stored data is unchanged; only the
                      display is masked. Only developers can change this, and every change is
                      audited below. The change applies live to all open portals.
                    </span>
                  }
                />
                <Space align="center" size={16} wrap>
                  <Switch
                    checked={slfMask.maskSensitiveSlfValues}
                    loading={slfMaskSaving}
                    onChange={handleToggleSlfMask}
                    checkedChildren="Masked"
                    unCheckedChildren="Visible"
                  />
                  <Text type="secondary">
                    {slfMask.maskSensitiveSlfValues
                      ? "Sensitive values are hidden as ***** for portal users."
                      : "Authorized portal users can see real sensitive values."}
                  </Text>
                  {slfMask.updatedAt && (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Last changed {new Date(slfMask.updatedAt).toLocaleString()}
                    </Text>
                  )}
                </Space>
                {slfMask.audit?.length > 0 && (
                  <>
                    <Divider style={{ margin: "16px 0 8px" }} />
                    <Text strong style={{ fontSize: 12 }}>Change history</Text>
                    <Table
                      size="small"
                      style={{ marginTop: 8 }}
                      dataSource={slfMask.audit.map((a, i) => ({ key: i, ...a }))}
                      pagination={{ pageSize: 5, hideOnSinglePage: true }}
                      columns={[
                        { title: "When", dataIndex: "at", key: "at", render: (v) => (v ? new Date(v).toLocaleString() : "—") },
                        { title: "Changed by", dataIndex: "changedByEmail", key: "changedByEmail", render: (v, r) => `${v || "—"}${r.changedByRole ? ` (${r.changedByRole})` : ""}` },
                        {
                          title: "Change",
                          key: "change",
                          render: (_, r) => (
                            <Space size={4}>
                              <Tag color={r.previousValue ? "volcano" : "green"}>{r.previousValue ? "Masked" : "Visible"}</Tag>
                              →
                              <Tag color={r.newValue ? "volcano" : "green"}>{r.newValue ? "Masked" : "Visible"}</Tag>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </>
                )}
              </Card>
              <Card
                style={{ marginTop: 0, borderRadius: 10 }}
                title={
                  <Space>
                    <SafetyCertificateOutlined style={{ color: "#722ed1" }} />
                    <Text strong>Dev Portal Credential</Text>
                  </Space>
                }
              >
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="Developer-only debugging access"
                  description={
                    <span>
                      This PIN gates developer access on the portal login page that lets you
                      open a portal user's session for debugging. Access requires
                      your developer email, your developer password, <b>and</b> this PIN. All
                      impersonation activity is logged. Never share the PIN.
                    </span>
                  }
                />
                <Collapse
                  style={{ marginBottom: 16 }}
                  items={[
                    {
                      key: "how-to",
                      label: (
                        <span>
                          <SafetyCertificateOutlined style={{ color: "#722ed1", marginRight: 6 }} />
                          How to Access a Portal Account
                        </span>
                      ),
                      children: (
                        <>
                          <ol style={{ paddingLeft: 18, margin: 0, lineHeight: 1.9 }}>
                            <li>
                              <b>Set the PIN here first.</b> On this tab (Developer Settings →
                              Dev Portal Credential), set or update the Dev Portal PIN using your
                              developer account password. The PIN is stored hashed; it is never shown again.
                            </li>
                            <li>
                              <b>Go to the Portal login page</b> and open Developer Portal Access.
                              Enter your developer email and your developer password.
                            </li>
                            <li>
                              <b>Enter this PIN</b> when prompted. It is validated on the server against
                              the stored hash (5 attempts, then a temporary lockout).
                            </li>
                            <li>
                              <b>Select the target Portal user</b> from the list shown after the PIN is
                              verified — this is the SLF/portal account you want to open.
                            </li>
                            <li>
                              <b>Start the session.</b> A short-lived debug (impersonation) session opens
                              that Portal user's account. The whole action is audit-logged.
                            </li>
                            <li>
                              <b>Exit</b> by logging out of the Portal — this ends the impersonation
                              session and returns you to the login page for the Admin/Developer side.
                            </li>
                          </ol>
                          <Alert
                            type="info"
                            showIcon
                            style={{ marginTop: 12 }}
                            message="Authorized use only"
                            description={
                              <ul style={{ paddingLeft: 18, margin: 0 }}>
                                <li>For authorized developer/administrator debugging access only.</li>
                                <li>Portal user passwords are never exposed — access uses your developer email + password and the PIN, never the portal user's password.</li>
                                <li>The PIN and session tokens are not displayed or logged; do not share or record them.</li>
                                <li>Confirm the selected Portal user before making any changes to avoid acting on the wrong account.</li>
                              </ul>
                            }
                          />
                        </>
                      ),
                    },
                  ]}
                />
                <Space style={{ marginBottom: 16 }} wrap>
                  <Tag color={devPortalStatus?.pinSet ? "green" : "red"}>
                    {devPortalStatus?.pinSet ? "PIN is set" : "No PIN set"}
                  </Tag>
                  {devPortalStatus?.locked && (
                    <Tag color="volcano">
                      Locked until {devPortalStatus.lockedUntil ? new Date(devPortalStatus.lockedUntil).toLocaleTimeString() : ""}
                    </Tag>
                  )}
                  {devPortalStatus?.updatedAt && (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Last updated {new Date(devPortalStatus.updatedAt).toLocaleString()}
                    </Text>
                  )}
                </Space>
                <Form form={devPinForm} layout="vertical" onFinish={handleSetDevPin} style={{ maxWidth: 420 }}>
                  <Form.Item
                    name="currentPassword"
                    label="Your Developer Password"
                    rules={[{ required: true, message: "Enter your developer account password" }]}
                  >
                    <Input.Password autoComplete="current-password" placeholder="Developer account password" />
                  </Form.Item>
                  <Form.Item
                    name="pin"
                    label={devPortalStatus?.pinSet ? "New PIN (6 digits)" : "Set PIN (6 digits)"}
                    rules={[{ required: true, pattern: /^\d{6}$/, message: "PIN must be exactly 6 digits" }]}
                  >
                    <Input.Password inputMode="numeric" maxLength={6} placeholder="6-digit PIN" />
                  </Form.Item>
                  <Form.Item
                    name="confirmPin"
                    label="Confirm PIN"
                    dependencies={["pin"]}
                    rules={[
                      { required: true, message: "Re-enter the PIN" },
                      ({ getFieldValue }) => ({
                        validator: (_, v) =>
                          !v || v === getFieldValue("pin")
                            ? Promise.resolve()
                            : Promise.reject(new Error("PINs do not match")),
                      }),
                    ]}
                  >
                    <Input.Password inputMode="numeric" maxLength={6} placeholder="Re-enter 6-digit PIN" />
                  </Form.Item>
                  <Space wrap>
                    <Button type="primary" htmlType="submit" loading={devPinSaving}>
                      {devPortalStatus?.pinSet ? "Update PIN" : "Set PIN"}
                    </Button>
                    <Button onClick={handleRegenerateDevPin} loading={devPinRegenerating}>
                      Forgot / Generate New PIN (email)
                    </Button>
                  </Space>
                </Form>
              </Card>
              <PlanningUnitAccessCard />
              </>
            ),
          },
          {
            key: "security",
            label: <span><LockOutlined /> Security</span>,
            children: (
              <Form form={form} layout="vertical" onFinish={handleSave} initialValues={settings}>
                {/* Security Settings */}
                <Card
                  style={{ marginTop: 0, borderRadius: 10 }}
                  title={
                    <Space>
                      <LockOutlined style={{ color: "#4096ff" }} />
                      <Text strong>Security Settings</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={8}>
                      <Form.Item name="sessionTimeout" label="Session Timeout (days)">
                        <InputNumber min={1} max={30} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="maxLoginAttempts" label="Max Login Attempts">
                        <InputNumber min={1} max={20} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="defaultRole" label="Default Role for New Users">
                        <Select>
                          <Option value="admin">Admin</Option>
                          <Option value="user">User</Option>
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="allowSignup" label="Allow Public Signup" valuePropName="checked">
                        <Switch checkedChildren="Yes" unCheckedChildren="No" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Maintenance */}
                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <DatabaseOutlined style={{ color: "#4096ff" }} />
                      <Text strong>Maintenance</Text>
                    </Space>
                  }
                >
                  <Row gutter={[16, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item name="maintenanceMode" label="Maintenance Mode" valuePropName="checked">
                        <Switch checkedChildren="On" unCheckedChildren="Off" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={[16, 0]}>
                    <Col xs={24}>
                      <Form.Item name="maintenanceMessage" label="Maintenance Message">
                        <TextArea rows={2} placeholder="System is under maintenance..." />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <div style={{ marginTop: 24, textAlign: "right" }}>
                  <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />} size="large"
                    style={{ borderRadius: 8, fontWeight: 600, paddingLeft: 32, paddingRight: 32 }}>
                    Save Settings
                  </Button>
                </div>
              </Form>
            ),
          },
          {
            key: "portal-security",
            label: <span><SafetyCertificateOutlined /> Portal Users Security</span>,
            children: (
              <Card
                style={{ borderRadius: 10 }}
                title={
                  <Space>
                    <SafetyCertificateOutlined style={{ color: "#4096ff" }} />
                    <Text strong>Portal Users Security Settings</Text>
                    <Tag>{filteredPortalSecurityUsers.length}</Tag>
                  </Space>
                }
                extra={
                  <Space wrap>
                    <Input
                      size="small"
                      allowClear
                      prefix={<SearchOutlined />}
                      placeholder="Search portal users"
                      value={portalSecuritySearch}
                      onChange={(e) => setPortalSecuritySearch(e.target.value)}
                      style={{ width: 220 }}
                    />
                    <Button size="small" icon={<ReloadOutlined />} onClick={fetchPortalSecurityUsers} loading={portalSecurityLoading}>
                      Refresh
                    </Button>
                  </Space>
                }
              >
                {/* <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12, borderRadius: 8 }}
                  message="Security controls here affect portal access immediately."
                  description="Use these settings for username/email changes, password resets, account blocking, account maintenance, hold/re-verification, warning emails, and portal-user security review."
                />
                <Alert
                  type="success"
                  showIcon
                  style={{ marginBottom: 12, borderRadius: 8 }}
                  message="Credential update permission is now managed per portal user."
                  description="Enable the credential switch only for users who are allowed to update their own username and password after email-code verification."
                /> */}
                <ResponsiveTable
                  dataSource={filteredPortalSecurityUsers}
                  rowKey="_id"
                  loading={portalSecurityLoading}
                  pagination={withSizeChanger({ pageSize: 15, size: "small" })}
                  scroll={{ x: 1120 }}
                  columns={[
                    {
                      title: "Portal User",
                      key: "user",
                      width: 240,
                      render: (_, user) => (
                        <Space direction="vertical" size={0}>
                          <Text strong style={{ fontSize: 12 }}>{`${user.firstName || ""} ${user.lastName || ""}`.trim() || "Portal User"}</Text>
                          <Text style={{ fontSize: 11, whiteSpace: "normal", wordBreak: "break-word" }}>@{user.username || user.email?.split("@")?.[0] || "username"}</Text>
                          <Text type="secondary" style={{ fontSize: 11, whiteSpace: "normal", wordBreak: "break-word" }}>{user.email}</Text>
                        </Space>
                      ),
                    },
                    {
                      title: "Company / SLF",
                      key: "company",
                      width: 260,
                      render: (_, user) => (
                        <Space direction="vertical" size={0}>
                          <Text style={{ fontSize: 12 }}>{user.companyName || "—"}</Text>
                          <Text type="secondary" style={{ fontSize: 11, whiteSpace: "normal", wordBreak: "break-word" }}>
                            {Array.isArray(user.assignedSlfName) ? user.assignedSlfName.join(", ") : user.assignedSlfName || "No SLF assigned"}
                          </Text>
                        </Space>
                      ),
                    },
                    {
                      title: "Account State",
                      key: "state",
                      width: 230,
                      render: (_, user) => (
                        <Space size={[4, 4]} wrap>
                          <Tag color={user.status === "approved" ? "green" : user.status === "pending" ? "gold" : "red"}>{user.status || "pending"}</Tag>
                          {user.verificationRequired && <Tag color="orange">Hold</Tag>}
                          {user.blocked && <Tag color="red">Blocked</Tag>}
                          {user.maintenanceMode && <Tag color="blue">Maintenance</Tag>}
                        </Space>
                      ),
                    },
                    {
                      title: "Warnings",
                      key: "warnings",
                      width: 150,
                      render: (_, user) => (
                        <Space direction="vertical" size={0}>
                          <Text style={{ fontSize: 12 }}>{Number(user.securityWarningCount || 0)} sent</Text>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            {user.lastSecurityWarningAt ? dayjs(user.lastSecurityWarningAt).format("MM/DD/YYYY h:mm A") : "No warning email"}
                          </Text>
                        </Space>
                      ),
                    },
                    {
                      title: "Credential Updates",
                      key: "credentialUpdates",
                      width: 170,
                      render: (_, user) => (
                        <Switch
                          size="small"
                          checked={!!user.allowCredentialSelfService}
                          checkedChildren="Allowed"
                          unCheckedChildren="Blocked"
                          onChange={(checked) =>
                            togglePortalSecurityFlag(user, { allowCredentialSelfService: checked })
                          }
                        />
                      ),
                    },
                    {
                      title: "Actions",
                      key: "actions",
                      width: 230,
                      fixed: "right",
                      render: (_, user) => (
                        <Space size={4} wrap className="portal-action-icons">
                          <Tooltip title="View submission records (CRUD)">
                            <Button
                              size="small"
                              type="text"
                              icon={<ContainerOutlined />}
                              style={{ color: "#13c2c2" }}
                              onClick={() => openSubmissionRecordModal(user)}
                            />
                          </Tooltip>
                          <Tooltip title="Manage access (disposal cells & portal features)">
                            <Button
                              size="small"
                              type="text"
                              icon={<ApartmentOutlined />}
                              style={{ color: "#722ed1" }}
                              onClick={() => openPortalAccessModal(user)}
                            />
                          </Tooltip>
                          <Tooltip title="Edit security settings">
                            <Button size="small" type="text" icon={<EditOutlined />} style={{ color: "#2f54eb" }} onClick={() => openPortalSecurityModal(user)} />
                          </Tooltip>
                          <Tooltip title="Reset password">
                            <Button size="small" type="text" icon={<LockOutlined />} style={{ color: "#fa8c16" }} onClick={() => {
                              setPortalPasswordModal({ open: true, record: user });
                              portalPasswordForm.resetFields();
                            }} />
                          </Tooltip>
                          <Tooltip title="Send warning email">
                            <Button
                              size="small"
                              type="text"
                              icon={<MailOutlined />}
                              style={{ color: user.securityWarningCount > 0 ? "#d4380d" : "#8c8c8c" }}
                              onClick={() => {
                                setPortalWarningModal({ open: true, record: user });
                                portalWarningForm.setFieldsValue({
                                  subject: "Portal Account Security Notice",
                                  message: `Hello ${user.firstName || "Portal User"},\n\nPlease review your SLF portal account activity and comply with the required portal account security measures.\n\nThank you.`,
                                });
                              }}
                            />
                          </Tooltip>
                          <Tooltip title={user.blocked ? "Unblock account" : "Block account"}>
                            <Button
                              size="small"
                              type="text"
                              icon={user.blocked ? <UnlockOutlined /> : <LockOutlined />}
                              className={user.blocked ? "portal-action-active" : ""}
                              style={{ color: user.blocked ? "#cf1322" : "#8c8c8c" }}
                              onClick={() => togglePortalSecurityFlag(user, {
                                blocked: !user.blocked,
                                blockedReason: !user.blocked ? "Blocked by admin security settings" : "",
                              })}
                            />
                          </Tooltip>
                          <Tooltip title={user.maintenanceMode ? "End maintenance" : "Hold for maintenance"}>
                            <Button
                              size="small"
                              type="text"
                              icon={<ToolOutlined />}
                              className={user.maintenanceMode ? "portal-action-active" : ""}
                              style={{ color: user.maintenanceMode ? "#1677ff" : "#8c8c8c" }}
                              onClick={() => togglePortalSecurityFlag(user, {
                                maintenanceMode: !user.maintenanceMode,
                                maintenanceReason: !user.maintenanceMode ? "Account under maintenance by admin" : "",
                              })}
                            />
                          </Tooltip>
                          <Tooltip title="Move to Dummy Data (removes from Portal Users list)">
                            <Popconfirm
                              title="Move to Dummy Data?"
                              description={`${user.firstName} ${user.lastName} will no longer appear in Portal Users. You can manage them in Dummy Data Configuration.`}
                              onConfirm={() => moveToDummy(user)}
                              okText="Move"
                              okButtonProps={{ style: { background: "#722ed1", borderColor: "#722ed1" } }}
                            >
                              <Button
                                size="small"
                                type="text"
                                icon={<ExperimentOutlined />}
                                style={{ color: "#722ed1" }}
                              />
                            </Popconfirm>
                          </Tooltip>
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
          {
            key: "portal-rules",
            label: <span><SafetyCertificateOutlined /> Portal User Rules</span>,
            children: <PortalUserRules />,
          },
          {
            key: "system",
            label: <span><ToolOutlined /> System &amp; Logs</span>,
            children: (
              <>
                {/* VERA Developer Mode */}
                <Card
                  style={{ borderRadius: 10 }}
                  title={
                    <Space>
                      <RobotOutlined style={{ color: "#722ed1" }} />
                      <Text strong>VERA Developer Mode</Text>
                    </Space>
                  }
                  extra={
                    <Switch
                      checked={veraDevMode}
                      loading={veraDevModeSaving}
                      onChange={saveVeraDevMode}
                      checkedChildren="On"
                      unCheckedChildren="Off"
                    />
                  }
                >
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    When enabled, VERA answers <strong>verified developer accounts</strong> with
                    application architecture, API, authentication, database, background-service and
                    diagnostics guidance, plus live curated operational metrics (system status,
                    submission statistics, service &amp; database health). This never affects portal
                    users or normal admins, and credentials, secrets, environment values and
                    connection strings stay blocked for everyone.
                  </Text>
                </Card>

                {/* App Logs */}
                <Card
                  style={{ marginTop: 16, borderRadius: 10 }}
                  title={
                    <Space>
                      <FileTextOutlined style={{ color: "#4096ff" }} />
                      <Text strong>App Logs</Text>
                      <Badge count={logsTotal} overflowCount={999} style={{ marginLeft: 4 }} />
                    </Space>
                  }
                  // The control bar wraps instead of forcing one row: on a phone
                  // these stack, on a laptop they sit inline. `flex: "1 1 <basis>"`
                  // lets each control shrink rather than overflow the card.
                  extra={
                    <Space wrap size={[8, 8]} style={{ rowGap: 8, maxWidth: "100%" }}>
                      <Select
                        value={logLevel}
                        onChange={(v) => {
                          setLogLevel(v);
                          setLogPage(1);
                          fetchLogs({ level: v, page: 1, showLoading: true });
                        }}
                        style={{ minWidth: 100 }}
                        size="small"
                        aria-label="Filter by log level"
                      >
                        <Option value="all">All Levels</Option>
                        <Option value="info">Info</Option>
                        <Option value="warn">Warning</Option>
                        <Option value="error">Error</Option>
                      </Select>
                      <RangePicker
                        size="small"
                        value={logRange}
                        onChange={(v) => {
                          setLogRange(v);
                          setLogPage(1);
                          fetchLogs({ range: v, page: 1, showLoading: true });
                        }}
                        style={{ maxWidth: 230 }}
                        aria-label="Filter by date range"
                      />
                      <Input
                        placeholder="User…"
                        value={logUser}
                        onChange={(e) => setLogUser(e.target.value)}
                        onPressEnter={() => { setLogPage(1); fetchLogs({ page: 1, showLoading: true }); }}
                        style={{ width: 130 }}
                        size="small"
                        allowClear
                        aria-label="Filter by user"
                      />
                      <Input
                        placeholder="Search logs..."
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        onPressEnter={() => { setLogPage(1); fetchLogs({ page: 1, showLoading: true }); }}
                        style={{ width: 160 }}
                        size="small"
                        allowClear
                        aria-label="Search logs"
                      />
                      <Tooltip title="Reload the current page">
                        <Button size="small" icon={<ReloadOutlined />} onClick={() => fetchLogs({ showLoading: true })}>
                          Refresh
                        </Button>
                      </Tooltip>
                      <Tooltip title="Download the filtered logs as CSV for analysis">
                        <Button
                          size="small"
                          icon={<DownloadOutlined />}
                          loading={logBusy === "export"}
                          onClick={() => downloadLogs("export")}
                        >
                          Export
                        </Button>
                      </Tooltip>
                      <Tooltip title="Download a durable NDJSON archive. Nothing is deleted or modified.">
                        <Button
                          size="small"
                          icon={<CloudDownloadOutlined />}
                          loading={logBusy === "backup"}
                          onClick={() => downloadLogs("backup")}
                        >
                          Backup
                        </Button>
                      </Tooltip>
                      <Tooltip title="Have VERA look for patterns in the filtered logs">
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          icon={<SafetyCertificateOutlined />}
                          loading={logBusy === "analyze"}
                          onClick={analyzeLogsWithVera}
                        >
                          VERA Detection
                        </Button>
                      </Tooltip>
                      <Popconfirm title="Clear all logs?" onConfirm={clearLogs}>
                        <Button size="small" danger icon={<DeleteOutlined />}>
                          Clear
                        </Button>
                      </Popconfirm>
                    </Space>
                  }
                >
                  <ResponsiveTable
                    dataSource={logs}
                    rowKey="_id"
                    size="small"
                    loading={logsLoading}
                    // CONTROLLED pagination: `total` is the server's count and the
                    // table only ever holds one page, so an admin can reach every
                    // record without the browser loading them all.
                    pagination={withSizeChanger({
                      current: logPage,
                      pageSize: logPageSize,
                      total: logsTotal,
                      size: "small",
                      pageSizeOptions: ["25", "50", "100", "250"],
                      showTotal: (t, r) => (t ? `${r[0]}-${r[1]} of ${t.toLocaleString()}` : "0 records"),
                      onChange: (page, size) => {
                        setLogPage(page);
                        setLogPageSize(size);
                        fetchLogs({ page, limit: size, showLoading: true });
                      },
                    })}
                    scroll={{ x: 950 }}
                    style={{ fontSize: 11 }}
                    className="compact-logs-table"
                    columns={[
                      {
                        title: "Time",
                        dataIndex: "createdAt",
                        key: "createdAt",
                        width: 130,
                        render: (v) => (
                          <Text style={{ fontSize: 11, whiteSpace: "nowrap" }}>
                            {dayjs(v).format("MMM DD, HH:mm:ss")}
                          </Text>
                        ),
                      },
                      {
                        title: "Level",
                        dataIndex: "level",
                        key: "level",
                        width: 65,
                        render: (v) => {
                          const colors = { info: "blue", warn: "orange", error: "red" };
                          return <Tag color={colors[v] || "default"} style={{ fontSize: 11, padding: "0 4px", lineHeight: "18px" }}>{v?.toUpperCase()}</Tag>;
                        },
                      },
                      {
                        title: "Action",
                        dataIndex: "action",
                        key: "action",
                        width: 180,
                        render: (v) => <Tag style={{ fontSize: 11, padding: "0 4px", lineHeight: "18px" }}>{v}</Tag>,
                      },
                      {
                        title: "Message",
                        dataIndex: "message",
                        key: "message",
                        ellipsis: true,
                        render: (v) => <Text style={{ fontSize: 11 }}>{v}</Text>,
                      },
                      {
                        title: "User",
                        dataIndex: "user",
                        key: "user",
                        width: 220,
                        ellipsis: true,
                        render: (v) => <Text style={{ fontSize: 11 }}>{v || "—"}</Text>,
                      },
                      {
                        title: "IP",
                        dataIndex: "ip",
                        key: "ip",
                        width: 150,
                        render: (v) => <Text style={{ fontSize: 11 }}>{v || "—"}</Text>,
                      },
                      {
                        title: "Location",
                        key: "location",
                        width: 250,
                        render: (_, log) => {
                          const geo = log.geo || {};
                          const label = geo.label || "—";
                          const isPrivate = geo.source === "private";
                          const isBrowser = geo.source === "browser";
                          const color = isBrowser ? "green" : isPrivate ? "default" : "blue";
                          const icon = isBrowser ? <AimOutlined /> : <EnvironmentOutlined />;
                          return (
                            <Tooltip
                              title={
                                geo.lat != null && geo.lng != null
                                  ? `${Number(geo.lat).toFixed(4)}, ${Number(geo.lng).toFixed(4)}${isBrowser ? " (shared by user)" : ""}`
                                  : label
                              }
                            >
                              <Tag color={color} icon={icon} style={{ fontSize: 11, maxWidth: 280, overflow: "hidden", whiteSpace: "nowrap" }}>
                                {label}
                              </Tag>
                            </Tooltip>
                          );
                        },
                      },
                    ]}
                  />
                </Card>

                {/*
                  VERA log detection results.

                  A DRAWER rather than a modal: findings are long-form and the
                  admin reads them beside the table. Width is a percentage on
                  small screens so it never overflows a phone, and capped on
                  desktop so the lines stay readable.

                  Each finding keeps VERA's four parts visually separate —
                  "Observed" is a fact from the aggregation, "Possible risk" is
                  an interpretation — so an interpretation can never be mistaken
                  for a confirmed incident.
                */}
                <Drawer
                  title={<span><SafetyCertificateOutlined style={{ color: "#722ed1", marginRight: 8 }} />VERA — Log Detection</span>}
                  open={veraLogOpen}
                  onClose={() => setVeraLogOpen(false)}
                  // Plain pixel width — the responsive clamp lives in index.css
                  // (.ant-drawer-content-wrapper), so there is no resize listener
                  // and no width measured at render time that a rotation would
                  // leave stale.
                  width={560}
                  styles={{ body: { paddingTop: 12 } }}
                >
                  {!veraLogResult ? (
                    <Skeleton active paragraph={{ rows: 6 }} />
                  ) : veraLogResult.error ? (
                    <Alert
                      type="warning"
                      showIcon
                      message="Analysis unavailable"
                      description={`${veraLogResult.error} The log table is unaffected — close this panel to keep browsing.`}
                    />
                  ) : (
                    <>
                      <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message={`${veraLogResult.scanned?.toLocaleString?.() || 0} log record(s) analyzed`}
                        description={
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            Findings are derived by counting matching records, not by summarizing text.
                            &quot;Observed&quot; is a fact; &quot;Possible risk&quot; is an interpretation to verify.
                          </Text>
                        }
                      />
                      {!veraLogResult.findings?.length ? (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={
                            veraLogResult.scanned
                              ? "No repeating pattern crossed a detection threshold in this window."
                              : "No logs matched the current filters."
                          }
                        />
                      ) : (
                        <List
                          itemLayout="vertical"
                          dataSource={veraLogResult.findings}
                          renderItem={(f) => {
                            const sev = VERA_SEVERITY[f.severity] || VERA_SEVERITY.informational;
                            return (
                              <List.Item key={f.id} style={{ paddingInline: 0 }}>
                                <Space direction="vertical" size={6} style={{ width: "100%" }}>
                                  <Space wrap size={6}>
                                    {/* Label beside the colour — colour is never the only cue. */}
                                    <Tag color={sev.color}>{sev.label}</Tag>
                                    <Text strong>{f.title}</Text>
                                    <Tag bordered={false}>{f.count} record(s)</Tag>
                                  </Space>
                                  <div style={{ fontSize: 12, lineHeight: 1.6 }}>
                                    <div><Text strong>Observed: </Text><Text>{f.observed}</Text></div>
                                    <div><Text strong>Detected pattern: </Text><Text>{f.detectedPattern}</Text></div>
                                    <div><Text strong>Possible risk: </Text><Text type="secondary">{f.possibleRisk}</Text></div>
                                    <div><Text strong>Recommendation: </Text><Text>{f.recommendation}</Text></div>
                                  </div>
                                  {!!f.evidence?.length && (
                                    <Collapse
                                      ghost
                                      size="small"
                                      items={[{
                                        key: "ev",
                                        label: <Text style={{ fontSize: 12 }}>Evidence ({f.evidence.length} sample record(s))</Text>,
                                        children: (
                                          <div style={{ overflowX: "auto" }}>
                                            {f.evidence.map((e, i) => (
                                              <div key={i} style={{ fontFamily: "monospace", fontSize: 11, whiteSpace: "nowrap", marginBottom: 4 }}>
                                                {dayjs(e.at).format("MM/DD HH:mm:ss")} · {e.level} · {e.action} · {e.user} · {e.ip}
                                              </div>
                                            ))}
                                          </div>
                                        ),
                                      }]}
                                    />
                                  )}
                                </Space>
                              </List.Item>
                            );
                          }}
                        />
                      )}
                    </>
                  )}
                </Drawer>
              </>
            ),
          },
          {
            // Automation Agent — config-only section under System & Logs (#5).
            key: "automation-agent",
            label: <span><RobotOutlined /> VERA &amp; AI Agent</span>,
            children: <AutomationAgentSettings isDark={isDark} />,
          },
          {
            key: "vera-workarounds",
            label: <span><RobotOutlined /> VERA Workarounds and Logs</span>,
            children: <VeraWorkarounds isDark={isDark} />,
          },
          {
            key: "deleted-submissions",
            label: <span><DeleteOutlined /> Deleted Submissions</span>,
            children: (
              <Card
                style={{ borderRadius: 10 }}
                title={
                  <Space>
                    <DeleteOutlined style={{ color: "#ff4d4f" }} />
                    <span>Deleted Submissions</span>
                    <Tag>{deletedEntries.length}</Tag>
                  </Space>
                }
                extra={
                  <Button icon={<ReloadOutlined />} size="small" onClick={fetchDeletedEntries} loading={deletedLoading}>
                    Refresh
                  </Button>
                }
              >
                {deletedEntries.length === 0 && !deletedLoading ? (
                  <div style={{ textAlign: "center", padding: "40px 0", color: isDark ? "#666" : "#999" }}>
                    <DeleteOutlined style={{ fontSize: 32, marginBottom: 12, opacity: 0.3 }} />
                    <div>No deleted submissions</div>
                    <Button type="link" size="small" loading={deletedLoading} onClick={fetchDeletedEntries} style={{ marginTop: 8 }}>Load deleted submissions</Button>
                  </div>
                ) : (
                  <ResponsiveTable
                    dataSource={deletedEntries}
                    rowKey="_id"
                    size="small"
                    loading={deletedLoading}
                    pagination={withSizeChanger({ pageSize: 15, size: "small" })}
                    scroll={{ x: 900 }}
                    columns={[
                      { title: "ID No.", dataIndex: "idNo", key: "idNo", width: 160, render: (v) => <Text strong style={{ fontSize: 12 }}>{v}</Text> },
                      { title: "LGU/Company", dataIndex: "lguCompanyName", key: "company", ellipsis: true, width: 200 },
                      { title: "Type", dataIndex: "companyType", key: "type", width: 80, render: (v) => <Tag color={v === "LGU" ? "blue" : "purple"} bordered={false}>{v}</Tag> },
                      { title: "Status (before delete)", dataIndex: "status", key: "status", width: 140, render: (v) => <Tag color={v === "pending" ? "orange" : v === "acknowledged" ? "green" : v === "rejected" ? "red" : v === "reverted" ? "volcano" : "default"}>{v?.charAt(0).toUpperCase() + v?.slice(1)}</Tag> },
                      { title: "Deleted At", dataIndex: "deletedAt", key: "deletedAt", width: 160, render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v ? dayjs(v).format("MM/DD/YYYY hh:mm A") : "—"}</Text> },
                      { title: "Deleted By", dataIndex: "deletedBy", key: "deletedBy", width: 120, render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v || "—"}</Text> },
                      {
                        title: "Actions", key: "actions", width: 200,
                        render: (_, r) => (
                          <Space size={4}>
                            <Tooltip title="Restore submission">
                              <Button size="small" icon={<UndoOutlined />} style={{ borderColor: "#52c41a", color: "#52c41a" }} onClick={() => restoreEntry(r._id)}>
                                Restore
                              </Button>
                            </Tooltip>
                            <Popconfirm
                              title="Permanently delete?"
                              description="This cannot be undone."
                              onConfirm={() => permanentDelete(r._id)}
                              okText="Delete Forever"
                              okButtonProps={{ danger: true }}
                            >
                              <Tooltip title="Delete forever">
                                <Button size="small" danger icon={<DeleteOutlined />}>Delete</Button>
                              </Tooltip>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                )}
              </Card>
            ),
          },          {
            key: "dashboard-display",
            label: <span><DashboardOutlined /> Dashboard Display</span>,
            children: (
              <Card
                style={{ borderRadius: 10 }}
                title={<Space><DashboardOutlined style={{ color: "#4096ff" }} /><Text strong>Dashboard Tab Visibility & Maintenance</Text></Space>}
                extra={<Button type="primary" icon={<SaveOutlined />} loading={dashSaving} onClick={saveDashboardTabs}>Save Dashboard Settings</Button>}
              >
                <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
                  Control which dashboard tabs are shown and set individual tabs to maintenance mode. Changes are reflected immediately on the Dashboard menu.
                </Text>
                <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                  {DASHBOARD_TABS.map((tab, idx) => {
                    const cfg = dashboardTabs[tab.key] || { visible: true, maintenance: false, maintenanceMessage: "" };
                    const isVisible = cfg.visible !== false;
                    const isMaint = cfg.maintenance === true;
                    return (
                      <div key={tab.key} style={{
                        padding: "12px 16px",
                        borderBottom: idx < DASHBOARD_TABS.length - 1 ? (isDark ? "1px solid #303030" : "1px solid #f0f0f0") : "none",
                        background: !isVisible ? (isDark ? "#1f1f1f" : "#fafafa") : isMaint ? (isDark ? "rgba(250,219,20,0.1)" : "#fffbe6") : "transparent",
                        borderRadius: 6,
                        opacity: isVisible ? 1 : 0.6,
                      }}>
                        <Row align="middle" gutter={16}>
                          <Col flex="auto">
                            <Space>
                              <span style={{ fontSize: 16 }}>{tab.icon}</span>
                              <Text strong style={{ fontSize: 14 }}>{tab.label}</Text>
                              {!isVisible && <Tag color="default">Hidden</Tag>}
                              {isMaint && <Tag color="warning">Maintenance</Tag>}
                            </Space>
                          </Col>
                          <Col>
                            <Space size="middle">
                              <Tooltip title={isVisible ? "Click to hide" : "Click to show"}>
                                <Switch
                                  checked={isVisible}
                                  onChange={v => handleDashTabChange(tab.key, "visible", v)}
                                  checkedChildren={<EyeOutlined />}
                                  unCheckedChildren={<EyeInvisibleOutlined />}
                                />
                              </Tooltip>
                              <Tooltip title="Maintenance mode">
                                <Switch
                                  checked={isMaint}
                                  onChange={v => handleDashTabChange(tab.key, "maintenance", v)}
                                  checkedChildren={<ToolOutlined />}
                                  unCheckedChildren={<ToolOutlined />}
                                  disabled={!isVisible}
                                  style={isMaint ? { background: "#faad14" } : {}}
                                />
                              </Tooltip>
                            </Space>
                          </Col>
                        </Row>
                        {isMaint && isVisible && (
                          <div style={{ marginTop: 8, paddingLeft: 32 }}>
                            <Input
                              size="small"
                              placeholder="Maintenance message (optional)"
                              value={cfg.maintenanceMessage || ""}
                              onChange={e => handleDashTabChange(tab.key, "maintenanceMessage", e.target.value)}
                              style={{ maxWidth: 500 }}
                              prefix={<ExclamationCircleOutlined style={{ color: "#faad14" }} />}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <Divider />
                <Row gutter={16}>
                  <Col>
                    <Button size="small" onClick={() => {
                      const all = {};
                      DASHBOARD_TABS.forEach(t => { all[t.key] = { ...(dashboardTabs[t.key] || {}), visible: true }; });
                      setDashboardTabs(all);
                    }}>Show All</Button>
                  </Col>
                  <Col>
                    <Button size="small" onClick={() => {
                      const all = {};
                      DASHBOARD_TABS.forEach(t => { all[t.key] = { ...(dashboardTabs[t.key] || {}), visible: false }; });
                      setDashboardTabs(all);
                    }}>Hide All</Button>
                  </Col>
                  <Col>
                    <Button size="small" danger onClick={() => {
                      const all = {};
                      DASHBOARD_TABS.forEach(t => { all[t.key] = { ...(dashboardTabs[t.key] || {}), maintenance: false, maintenanceMessage: "" }; });
                      setDashboardTabs(all);
                    }}>Disable All Maintenance</Button>
                  </Col>
                </Row>
              </Card>
            ),
          },
          {
            key: "non-operational-slf",
            label: <span><StopOutlined /> Non-Operational SLFs</span>,
            children: (
              <Card
                style={{ borderRadius: 10 }}
                title={
                  <Space>
                    <StopOutlined style={{ color: "#faad14" }} />
                    <span>Non-Operational SLF Visibility</span>
                    <Tag color={nonOpSlf.enabled ? "orange" : "default"}>
                      {nonOpSlf.enabled ? "Hiding" : "Showing all"}
                    </Tag>
                  </Space>
                }
                extra={
                  <Button
                    icon={<ReloadOutlined />}
                    size="small"
                    onClick={fetchNonOperationalSlf}
                    loading={nonOpLoading}
                  >
                    Refresh
                  </Button>
                }
              >
                <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                  When a facility is marked <b>non-operational</b>, its data can be hidden{" "}
                  <b>across the whole app</b> — every Portal Submissions tab (baseline data,
                  submissions, summaries, reports, cell placements) and the dashboards that read
                  them. Nothing is deleted: turning this off brings it all back, and any facility
                  below can be kept visible on its own.
                </Text>
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="Two things worth knowing before you turn this on"
                  description={
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
                      <li>
                        <b>The facility itself stays visible in SLF Monitoring.</b> Only its
                        records are hidden — that screen is where a facility&apos;s status is
                        reviewed and changed, so hiding it there would remove the only way to mark
                        it operational again.
                      </li>
                      <li>
                        <b>It applies to the SLF Portal too.</b> A portal user assigned to a hidden
                        facility will not see that facility&apos;s own history. Use{" "}
                        <b>Keep visible</b> on that row if its operators still need access.
                      </li>
                    </ul>
                  }
                />

                <Row gutter={[16, 16]} align="middle" style={{ marginBottom: 16 }}>
                  <Col xs={24} md={12}>
                    <Space>
                      <Switch
                        checked={nonOpSlf.enabled}
                        loading={nonOpSaving}
                        onChange={toggleNonOperationalHiding}
                        checkedChildren="On"
                        unCheckedChildren="Off"
                      />
                      <Text strong>Hide non-operational SLF data</Text>
                    </Space>
                  </Col>
                  <Col xs={24} md={12}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {nonOpSlf.facilities.length === 0
                        ? "No facility is currently marked non-operational."
                        : `${nonOpSlf.facilities.filter((f) => !f.alwaysVisible).length} of ${nonOpSlf.facilities.length} non-operational facility(ies) would be hidden — ` +
                          `${nonOpSlf.facilities
                            .filter((f) => !f.alwaysVisible)
                            .reduce((sum, f) => sum + (f.recordCount || 0), 0)
                            .toLocaleString()} record(s).`}
                    </Text>
                  </Col>
                </Row>

                {nonOpSlf.facilities.length === 0 && !nonOpLoading ? (
                  <div style={{ textAlign: "center", padding: "32px 0", color: isDark ? "#666" : "#999" }}>
                    <StopOutlined style={{ fontSize: 32, marginBottom: 12, opacity: 0.3 }} />
                    <div>Every facility is currently operational.</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Mark a facility non-operational in SLF Monitoring and it will appear here.
                    </Text>
                    <div>
                      <Button type="link" size="small" loading={nonOpLoading} onClick={fetchNonOperationalSlf}>
                        Reload
                      </Button>
                    </div>
                  </div>
                ) : (
                  <ResponsiveTable
                    dataSource={nonOpSlf.facilities}
                    rowKey="_id"
                    size="small"
                    loading={nonOpLoading}
                    pagination={withSizeChanger({ pageSize: 10, size: "small" })}
                    scroll={{ x: 800 }}
                    columns={[
                      { title: "Province", dataIndex: "province", key: "province", width: 150 },
                      {
                        title: "SLF",
                        dataIndex: "lgu",
                        key: "lgu",
                        width: 260,
                        ellipsis: true,
                        render: (v) => <Text strong>{v || "—"}</Text>,
                      },
                      {
                        title: "Status",
                        dataIndex: "statusOfSLF",
                        key: "statusOfSLF",
                        width: 150,
                        render: (v) => <Tag color="red">{v || "—"}</Tag>,
                      },
                      {
                        title: "Records",
                        dataIndex: "recordCount",
                        key: "recordCount",
                        width: 110,
                        align: "center",
                        render: (v) => <Tag color={v ? "blue" : "default"}>{(v || 0).toLocaleString()}</Tag>,
                      },
                      {
                        // Per-facility override, so a closed site still under
                        // review keeps its records in the lists.
                        title: "Keep visible",
                        key: "alwaysVisible",
                        width: 130,
                        align: "center",
                        render: (_, r) => (
                          <Tooltip title="Keep this facility's records visible even while hiding is on">
                            <Switch
                              size="small"
                              checked={!!r.alwaysVisible}
                              disabled={nonOpSaving}
                              onChange={(checked) => toggleNonOperationalException(r._id, checked)}
                            />
                          </Tooltip>
                        ),
                      },
                      {
                        title: "Effect",
                        key: "effect",
                        width: 130,
                        render: (_, r) =>
                          !nonOpSlf.enabled ? (
                            <Tag>Visible</Tag>
                          ) : r.alwaysVisible ? (
                            <Tag color="green">Visible</Tag>
                          ) : (
                            <Tag color="orange">Hidden</Tag>
                          ),
                      },
                    ]}
                  />
                )}
              </Card>
            ),
          },
          {
            key: "deleted-slf-data",
            label: <span><DatabaseOutlined /> Deleted SLF Data</span>,
            children: (
              <Card
                style={{ borderRadius: 10 }}
                title={
                  <Space>
                    <DeleteOutlined style={{ color: "#ff4d4f" }} />
                    <span>Deleted SLF Data</span>
                    <Tag>{deletedSlfEntries.length}</Tag>
                  </Space>
                }
                extra={
                  <Button icon={<ReloadOutlined />} size="small" onClick={fetchDeletedSlfEntries} loading={deletedSlfLoading}>
                    Refresh
                  </Button>
                }
              >
                {deletedSlfEntries.length === 0 && !deletedSlfLoading ? (
                  <div style={{ textAlign: "center", padding: "40px 0", color: isDark ? "#666" : "#999" }}>
                    <DeleteOutlined style={{ fontSize: 32, marginBottom: 12, opacity: 0.3 }} />
                    <div>No deleted SLF data</div>
                    <Button type="link" size="small" loading={deletedSlfLoading} onClick={fetchDeletedSlfEntries} style={{ marginTop: 8 }}>Load deleted SLF data</Button>
                  </div>
                ) : (
                  <ResponsiveTable
                    dataSource={deletedSlfEntries}
                    rowKey="_id"
                    size="small"
                    loading={deletedSlfLoading}
                    pagination={withSizeChanger({ pageSize: 15, size: "small" })}
                    scroll={{ x: 900 }}
                    columns={[
                      { title: "Data Year", dataIndex: "dataYear", key: "dataYear", width: 90, render: (v) => <Tag color="blue">{v || "—"}</Tag> },
                      { title: "Province", dataIndex: "province", key: "province", width: 160 },
                      { title: "LGU", dataIndex: "lgu", key: "lgu", width: 180, ellipsis: true, render: (v) => <Text strong>{v || "—"}</Text> },
                      { title: "Category", dataIndex: "category", key: "category", width: 120, render: (v) => v ? <Tag>{v}</Tag> : "—" },
                      { title: "Status", dataIndex: "statusOfSLF", key: "statusOfSLF", width: 150, render: (v) => <Tag color={/operational/i.test(v || "") && !/non/i.test(v || "") ? "green" : /non/i.test(v || "") ? "red" : "default"}>{v || "—"}</Tag> },
                      { title: "Deleted At", dataIndex: "deletedAt", key: "deletedAt", width: 170, render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v ? dayjs(v).format("MM/DD/YYYY hh:mm A") : "—"}</Text> },
                      { title: "Deleted By", dataIndex: "deletedBy", key: "deletedBy", width: 120, render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v || "—"}</Text> },
                      {
                        title: "Actions", key: "actions", width: 200,
                        render: (_, r) => (
                          <Space size={4}>
                            <Tooltip title="Restore SLF data">
                              <Button size="small" icon={<UndoOutlined />} style={{ borderColor: "#52c41a", color: "#52c41a" }} onClick={() => restoreSlfEntry(r._id)}>
                                Restore
                              </Button>
                            </Tooltip>
                            <Popconfirm
                              title="Permanently delete?"
                              description="This cannot be undone."
                              onConfirm={() => permanentDeleteSlfEntry(r._id)}
                              okText="Delete Forever"
                              okButtonProps={{ danger: true }}
                            >
                              <Tooltip title="Delete forever">
                                <Button size="small" danger icon={<DeleteOutlined />}>Delete</Button>
                              </Tooltip>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                )}
              </Card>
            ),
          },
          ...(isDeveloper
            ? [
                {
                  key: "dummy-data",
                  label: <span><ExperimentOutlined /> Dummy Data Config</span>,
                  children: <DummyDataConfig isDark={isDark} />,
                },
              ]
            : []),
          {
            key: "slf-data-files",
            label: <span><FolderOpenOutlined /> SLF Data Table Files</span>,
            children: <SLFDataTableFiles isDark={isDark} />,
          },
          // Developer-only raw submission maintenance + volume analysis. Gated
          // here AND on every backend route it calls (frontend hiding alone is
          // not access control).
          ...(isDeveloper
            ? [
                {
                  key: "submission-raw-data",
                  label: <span><DatabaseOutlined /> Submission RAW Data</span>,
                  children: <SubmissionRawData isDark={isDark} />,
                },
                {
                  key: "region3-lgu",
                  label: <span><EnvironmentOutlined /> Region 3 LGU Data</span>,
                  children: <Region3LguData isDark={isDark} />,
                },
              ]
            : []),
          // {
          //   key: "accounts",
          //   label: <span><TeamOutlined /> Accounts &amp; Roles</span>,
          //   children: <AccountSettings isDark={isDark} />,
          // },
        ])}
      />
      <Modal
        title="Portal User Security"
        open={portalSecurityModal.open}
        onCancel={() => setPortalSecurityModal({ open: false, record: null })}
        onOk={savePortalSecurity}
        confirmLoading={portalSecuritySaving}
        okText="Save Security Settings"
        width={720}
        destroyOnHidden
      >
        <Form form={portalSecurityForm} layout="vertical">
          <Form.Item
            name="username"
            label="Username"
            rules={[{ required: true, message: "Username is required" }]}
          >
            <Input prefix={<UserOutlined />} />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Email is required" },
              { type: "email", message: "Enter a valid email" },
            ]}
          >
            <Input prefix={<MailOutlined />} />
          </Form.Item>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={6}>
              <Form.Item name="blocked" label="Block Account" valuePropName="checked">
                <Switch checkedChildren="Blocked" unCheckedChildren="Open" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="maintenanceMode" label="Maintenance" valuePropName="checked">
                <Switch checkedChildren="On" unCheckedChildren="Off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="verificationRequired" label="Hold / Re-verify" valuePropName="checked">
                <Switch checkedChildren="Hold" unCheckedChildren="Clear" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="allowCredentialSelfService" label="Credential Updates" valuePropName="checked">
                <Switch checkedChildren="Allow" unCheckedChildren="Block" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="blockedReason" label="Blocking Reason">
            <TextArea rows={2} placeholder="Reason shown to the portal user when blocked" />
          </Form.Item>
          <Form.Item name="maintenanceReason" label="Maintenance Note">
            <TextArea rows={2} placeholder="Reason shown to the portal user during account maintenance" />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={
          <Space>
            <ApartmentOutlined style={{ color: "#722ed1" }} />
            <span>
              Manage Access
              {portalAccessModal.record ? ` — ${`${portalAccessModal.record.firstName || ""} ${portalAccessModal.record.lastName || ""}`.trim() || portalAccessModal.record.email}` : ""}
            </span>
          </Space>
        }
        open={portalAccessModal.open}
        onCancel={() => setPortalAccessModal({ open: false, record: null })}
        onOk={savePortalAccess}
        confirmLoading={portalSecuritySaving}
        okText="Save Access"
        okButtonProps={{ icon: <SaveOutlined /> }}
        width={640}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16, borderRadius: 8 }}
          message="Control what this portal user can do"
          description="Disable a feature to remove it from the SLF portal for this user. Restrict disposal cells to limit which open cells they can submit volume waste into. Leave cells empty to allow all admin-opened cells."
        />
        <Form form={portalAccessForm} layout="vertical">
          <Row gutter={[16, 0]}>
            <Col xs={24} md={8}>
              <Form.Item name="canSubmitDisposal" label="Submit Disposal Entries" valuePropName="checked">
                <Switch checkedChildren="Allowed" unCheckedChildren="Blocked" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="canEditBaseline" label="Edit Baseline Data" valuePropName="checked">
                <Switch checkedChildren="Allowed" unCheckedChildren="Blocked" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="canUploadExcel" label="Upload Excel Files" valuePropName="checked">
                <Switch checkedChildren="Allowed" unCheckedChildren="Blocked" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="allowedCells"
            label={
              <Space size={4}>
                <ContainerOutlined style={{ color: "#722ed1" }} />
                <span>Allowed Disposal Cells</span>
              </Space>
            }
            tooltip="Only open cells configured on the SLF Data Table (Cell Infrastructure) appear here. Empty = all open cells allowed."
          >
            <Select
              mode="tags"
              allowClear
              loading={portalAccessCellLoading}
              placeholder={
                portalAccessCellLoading
                  ? "Loading open cells..."
                  : portalAccessCellOptions.length
                    ? "Select open cells (empty = all allowed)"
                    : "No open cells configured — leave empty to allow all"
              }
              options={portalAccessCellOptions}
              tokenSeparators={[","]}
            />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={
          <Space>
            <ContainerOutlined style={{ color: "#13c2c2" }} />
            <span>
              Submission Records
              {submissionRecordModal.user
                ? ` — ${`${submissionRecordModal.user.firstName || ""} ${submissionRecordModal.user.lastName || ""}`.trim() || submissionRecordModal.user.email}`
                : ""}
            </span>
          </Space>
        }
        open={submissionRecordModal.open}
        onCancel={() => setSubmissionRecordModal({ open: false, user: null })}
        footer={
          <Button onClick={() => setSubmissionRecordModal({ open: false, user: null })}>
            Close
          </Button>
        }
        width={960}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12, borderRadius: 8 }}
          message="Raw disposal submissions for this portal user"
          description="View, edit, change status, or delete the submissions raised by this account. Changes apply immediately to the live records."
        />
        <ResponsiveTable
          dataSource={submissionRecords}
          rowKey="_id"
          loading={submissionRecordsLoading}
          pagination={withSizeChanger({ pageSize: 8, size: "small" })}
          scroll={{ x: 820 }}
          columns={[
            {
              title: "ID No.",
              dataIndex: "idNo",
              key: "idNo",
              width: 150,
              render: (v, r) => (
                <Space direction="vertical" size={0}>
                  <Text strong style={{ fontSize: 12 }}>{v || "—"}</Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {r.dateOfDisposal ? dayjs(r.dateOfDisposal).format("MM/DD/YYYY") : "No date"}
                  </Text>
                </Space>
              ),
            },
            {
              title: "Company",
              dataIndex: "lguCompanyName",
              key: "company",
              render: (v, r) => (
                <Space direction="vertical" size={0}>
                  <Text style={{ fontSize: 12 }}>{v || "—"}</Text>
                  <Tag color={r.companyType === "Private" ? "green" : "blue"} style={{ fontSize: 10 }}>
                    {r.companyType || "—"}
                  </Tag>
                </Space>
              ),
            },
            {
              title: "Trucks",
              key: "trucks",
              width: 70,
              align: "center",
              render: (_, r) => (Array.isArray(r.trucks) ? r.trucks.length : r.truckCount || 0),
            },
            {
              title: "Status",
              dataIndex: "status",
              key: "status",
              width: 120,
              render: (v) => {
                const colors = {
                  pending: "gold",
                  acknowledged: "green",
                  rejected: "red",
                  reverted: "volcano",
                  revert_requested: "orange",
                };
                return <Tag color={colors[v] || "default"}>{String(v || "pending").replace("_", " ")}</Tag>;
              },
            },
            {
              title: "Actions",
              key: "actions",
              width: 180,
              fixed: "right",
              render: (_, r) => (
                <Space size={4} wrap>
                  <Tooltip title="Edit company / type">
                    <Button size="small" type="text" icon={<EditOutlined />} style={{ color: "#2f54eb" }} onClick={() => handleSubmissionRecordEdit(r)} />
                  </Tooltip>
                  <Tooltip title="Acknowledge">
                    <Button size="small" type="text" icon={<CheckCircleOutlined />} style={{ color: "#52c41a" }} onClick={() => handleSubmissionRecordStatus(r, "acknowledged")} />
                  </Tooltip>
                  <Tooltip title="Reject">
                    <Button size="small" type="text" icon={<CloseCircleOutlined />} style={{ color: "#fa8c16" }} onClick={() => handleSubmissionRecordStatus(r, "rejected")} />
                  </Tooltip>
                  <Tooltip title="Delete submission">
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleSubmissionRecordDelete(r)} />
                  </Tooltip>
                </Space>
              ),
            },
          ]}
          locale={{ emptyText: <Empty description="No submissions for this user" /> }}
        />
      </Modal>
      <Modal
        title="Reset Portal Password"
        open={portalPasswordModal.open}
        onCancel={() => setPortalPasswordModal({ open: false, record: null })}
        onOk={resetPortalPassword}
        confirmLoading={portalSecuritySaving}
        okText="Reset Password"
        destroyOnHidden
      >
        <Form form={portalPasswordForm} layout="vertical">
          <Form.Item
            name="password"
            label="New Password"
            rules={[{ required: true, min: 6, message: "Password must be at least 6 characters" }]}
          >
            <Input.Password prefix={<LockOutlined />} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title="Send Security Warning Email"
        open={portalWarningModal.open}
        onCancel={() => setPortalWarningModal({ open: false, record: null })}
        onOk={sendPortalWarning}
        confirmLoading={portalSecuritySaving}
        okText="Send Warning"
        width={680}
        destroyOnHidden
      >
        <Form form={portalWarningForm} layout="vertical">
          <Form.Item name="subject" label="Subject" rules={[{ required: true, message: "Subject is required" }]}>
            <Input prefix={<MailOutlined />} />
          </Form.Item>
          <Form.Item name="message" label="Message" rules={[{ required: true, message: "Message is required" }]}>
            <TextArea rows={7} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Drive Test Upload Modal */}
      <Modal
        title={
          <Space>
            <UploadOutlined style={{ color: "#13c2c2" }} />
            <span>Google Drive Test Upload</span>
          </Space>
        }
        open={testUploadModal.open}
        onCancel={() => setTestUploadModal({ open: false })}
        footer={
          <Space>
            <Button onClick={() => setTestUploadModal({ open: false })}>Close</Button>
            <Button
              type="primary"
              icon={<UploadOutlined />}
              loading={testUploading}
              onClick={handleTestUpload}
            >
              Run Test Upload
            </Button>
          </Space>
        }
        width={560}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16, borderRadius: 8 }}
          message="Uploads a real sample file to each configured Drive folder and verifies folder access, upload, metadata, view URL, and cleanup."
          description="Success is only reported after an actual file is uploaded. Choose to keep the file (marked as a test file) or delete it automatically."
        />
        <Row gutter={[12, 12]} align="middle" style={{ marginBottom: 16 }}>
          <Col xs={24} md={12}>
            <Text style={{ fontSize: 12, display: "block", marginBottom: 4 }}>Sample file type</Text>
            <Select
              value={testFileType}
              onChange={setTestFileType}
              style={{ width: "100%" }}
              options={[
                { value: "text", label: "Text (.txt)" },
                { value: "image", label: "Image (.png)" },
                { value: "pdf", label: "PDF (.pdf)" },
                { value: "excel", label: "Excel/CSV (.csv)" },
              ]}
            />
          </Col>
          <Col xs={24} md={12}>
            <Text style={{ fontSize: 12, display: "block", marginBottom: 4 }}>Keep uploaded test file</Text>
            <Switch
              checked={testKeep}
              onChange={setTestKeep}
              checkedChildren="Keep"
              unCheckedChildren="Delete"
            />
            <Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>
              {testKeep ? "File is kept and tagged [TEST]." : "File is deleted after verification."}
            </Text>
          </Col>
        </Row>
        {testUploading && (
          <div style={{ textAlign: "center", padding: "24px 0" }}>
            <Spin size="large" tip="Uploading test file…" />
          </div>
        )}
        {testUploadResults && !testUploading && (
          <div>
            <Alert
              type={testUploadResults.ok ? "success" : "error"}
              showIcon
              icon={testUploadResults.ok ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
              style={{ marginBottom: 12, borderRadius: 8 }}
              message={testUploadResults.message}
            />
            {(testUploadResults.results || []).map((r) => {
              const stepLabels = [
                ["folderAccess", "Folder access"],
                ["upload", "File upload"],
                ["metadata", "Metadata"],
                ["viewUrl", "View URL"],
                ["cleanup", "Cleanup"],
              ];
              return (
                <div
                  key={r.key}
                  style={{
                    padding: "8px 12px",
                    marginBottom: 6,
                    borderRadius: 8,
                    background: r.success ? "#f6ffed" : "#fff2f0",
                    border: `1px solid ${r.success ? "#b7eb8f" : "#ffccc7"}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {r.success
                      ? <CheckCircleOutlined style={{ color: "#52c41a", fontSize: 16 }} />
                      : <CloseCircleOutlined style={{ color: "#ff4d4f", fontSize: 16 }} />}
                    <Text strong style={{ fontSize: 13, flex: 1 }}>{r.label}</Text>
                    <Tag color={r.success ? "success" : "error"}>{r.success ? "OK" : "Failed"}</Tag>
                  </div>
                  <Text type="secondary" style={{ fontSize: 11, display: "block", margin: "4px 0" }}>{r.message}</Text>
                  {r.steps && (
                    <Space size={4} wrap style={{ marginTop: 2 }}>
                      {stepLabels.map(([key, label]) => {
                        const val = r.steps[key];
                        if (val === null) return null; // cleanup skipped (keep=true)
                        return (
                          <Tag key={key} color={val ? "green" : "default"} style={{ fontSize: 10 }}>
                            {val ? "✓" : "•"} {label}
                          </Tag>
                        );
                      })}
                    </Space>
                  )}
                  {r.success && (r.fileName || r.mimeType || r.size != null) && (
                    <Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 4 }}>
                      {r.fileName ? `${r.fileName} · ` : ""}{r.mimeType || ""}{r.size != null ? ` · ${(r.size / 1024).toFixed(1)} KB` : ""}
                      {r.fileId ? ` · ID ${r.fileId}` : ""}
                    </Text>
                  )}
                  {r.webViewLink && (
                    <a href={r.webViewLink} target="_blank" rel="noreferrer" style={{ fontSize: 11 }}>Open kept test file ↗</a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}
