import { holidayCampaignName } from '../utils/holidayCopy';
import {
  useEffect,
  useState
} from 'react';

import {
  Link,
  useParams
} from 'react-router-dom';

import {
  Archive,
  Gift,
  PlayCircle,
  Save,
  Settings,
  StopCircle,
  X
} from 'lucide-react';

import {
  api,
  getErrorMessage
} from '../utils/api';

import {
  useAuth
} from '../context/AuthContext';

import {
  useCampaign
} from '../context/CampaignContext';

import ConfirmModal from '../components/ConfirmModal';
import CampaignTagDownload from '../components/CampaignTagDownload';

export default function CampaignDetailPage() {
  const { id } =
    useParams();

  const { user } =
    useAuth();

  const {
    refreshCampaigns,
    activeCampaign
  } = useCampaign();

  const [
    data,
    setData
  ] = useState(null);

  const [sharedWishlists, setSharedWishlists] = useState(null);
  const [sharedError, setSharedError] = useState('');

  useEffect(() => {
    let active = true;
    setSharedWishlists(null);
    setSharedError('');
    api.get('/officer/shared-wishlists', { params: { campaignId: id } })
      .then(({ data: result }) => { if (active) setSharedWishlists(result.wishlists); })
      .catch(err => { if (active) setSharedError(getErrorMessage(err)); });
    return () => { active = false; };
  }, [id]);

  const [
    form,
    setForm
  ] = useState(null);

  const [
    error,
    setError
  ] = useState('');

  const [
    success,
    setSuccess
  ] = useState('');

  const [
    settingsMessage,
    setSettingsMessage
  ] = useState('');

  const [
    saving,
    setSaving
  ] = useState(false);

  const [
    actionBusy,
    setActionBusy
  ] = useState(false);

  const [
    confirmAction,
    setConfirmAction
  ] = useState(null);

  const [
    showSettings,
    setShowSettings
  ] = useState(false);

  function makeForm(
    campaign
  ) {
    return {
      name:
        holidayCampaignName(campaign.name),

      academicPeriod:
        campaign.academicPeriod ||
        '',

      description:
        campaign.description ||
        '',

      startDate:
        toLocalInput(
          campaign.startDate
        ),

      deadline:
        toLocalInput(
          campaign.deadline
        )
    };
  }

  async function load() {
    try {
      setError('');

      const response =
        await api.get(
          `/officer/campaigns/${id}`
        );

      setData(
        response.data
      );

      setForm(
        makeForm(
          response.data.campaign
        )
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err
        )
      );
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!success) {
      return;
    }

    const timeout =
      window.setTimeout(
        () => {
          setSuccess('');
        },
        4500
      );

    return () => {
      window.clearTimeout(
        timeout
      );
    };
  }, [success]);

  useEffect(() => {
    if (!settingsMessage) {
      return;
    }

    const timeout =
      window.setTimeout(
        () => {
          setSettingsMessage('');
        },
        4500
      );

    return () => {
      window.clearTimeout(
        timeout
      );
    };
  }, [settingsMessage]);

  function update(
    event
  ) {
    setForm(
      (current) => ({
        ...current,

        [event.target.name]:
          event.target.value
      })
    );

    if (settingsMessage) {
      setSettingsMessage('');
    }
  }

  function hasCampaignChanges() {
    if (
      !data?.campaign ||
      !form
    ) {
      return false;
    }

    const original =
      makeForm(
        data.campaign
      );

    return (
      form.name !==
        original.name ||
      form.academicPeriod !==
        original.academicPeriod ||
      form.description !==
        original.description ||
      form.startDate !==
        original.startDate ||
      form.deadline !==
        original.deadline
    );
  }

  function openSettings() {
    if (
      data?.campaign
    ) {
      setForm(
        makeForm(
          data.campaign
        )
      );
    }

    setError('');
    setSuccess('');
    setSettingsMessage('');

    setShowSettings(
      true
    );
  }

  function cancelSettings() {
    if (saving) {
      return;
    }

    if (
      data?.campaign
    ) {
      setForm(
        makeForm(
          data.campaign
        )
      );
    }

    setError('');
    setSettingsMessage('');

    setShowSettings(
      false
    );
  }

  async function save(
    event
  ) {
    event.preventDefault();

    setError('');
    setSettingsMessage('');

    if (
      !hasCampaignChanges()
    ) {
      setSettingsMessage(
        'No changes were made.'
      );

      return;
    }

    setSaving(
      true
    );

    try {
      await api.patch(
        `/officer/campaigns/${id}`,
        {
          ...form,

          startDate:
            new Date(
              form.startDate
            ).toISOString(),

          deadline:
            new Date(
              form.deadline
            ).toISOString()
        }
      );

      await Promise.all([
        load(),
        refreshCampaigns()
      ]);

      setSettingsMessage(
        'Campaign settings updated successfully.'
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err
        )
      );
    } finally {
      setSaving(
        false
      );
    }
  }

  function requestActivate() {
    const campaign =
      data?.campaign;

    if (!campaign) {
      return;
    }

    const start =
      new Date(
        campaign.startDate
      );

    const now =
      new Date();

    const startsLater =
      start > now;

    setConfirmAction({
      type:
        'activate',

      title:
        `Activate “${holidayCampaignName(campaign.name)}”?`,

      message:
        startsLater
          ? `This will make this the only active MIDSA WishLink campaign. QR reservations will still wait until ${formatDateTime(
              campaign.startDate
            )}, the campaign start date.`
          : 'This will make this the only active MIDSA WishLink campaign and allow donors to reserve available wishes through their QR pages.',

      confirmLabel:
        'Activate campaign',

      tone:
        'success'
    });
  }

  function requestComplete() {
    const campaign =
      data?.campaign;

    if (!campaign) {
      return;
    }

    setConfirmAction({
      type:
        'complete',

      title:
        `Complete “${holidayCampaignName(campaign.name)}”?`,

      message:
        'Donors will no longer be able to make new reservations under this campaign. Existing records and campaign history will remain available.',

      confirmLabel:
        'Complete campaign',

      tone:
        'danger'
    });
  }

  function requestArchive() {
    const campaign =
      data?.campaign;

    if (!campaign) {
      return;
    }

    setConfirmAction({
      type:
        'archive',

      title:
        `Archive “${holidayCampaignName(campaign.name)}”?`,

      message:
        'The campaign will be kept for historical records but moved out of the normal active campaign view. Its data will not be deleted.',

      confirmLabel:
        'Archive campaign',

      tone:
        'primary'
    });
  }

  async function runConfirmedAction() {
    if (
      !confirmAction
    ) {
      return;
    }

    setActionBusy(
      true
    );

    setError('');
    setSuccess('');
    setSettingsMessage('');

    try {
      const endpoint = {
        activate:
          'activate',

        complete:
          'complete',

        archive:
          'archive'
      }[
        confirmAction.type
      ];

      const response =
        await api.patch(
          `/officer/campaigns/${id}/${endpoint}`
        );

      setConfirmAction(
        null
      );

      await Promise.all([
        load(),
        refreshCampaigns()
      ]);

      setSuccess(
        response.data.message ||
        'Campaign updated successfully.'
      );
    } catch (err) {
      setConfirmAction(
        null
      );

      setError(
        getErrorMessage(
          err
        )
      );
    } finally {
      setActionBusy(
        false
      );
    }
  }

  if (
    !data ||
    !form
  ) {
    return (
      <div className="page">
        {error ||
          'Loading campaign…'}
      </div>
    );
  }

  const {
    campaign,
    stats,
    foundations
  } =
    data;

  const isCurrentActive =
    activeCampaign?._id ===
    campaign._id;

  const canEditSettings =
    user?.role ===
      'admin' &&
    campaign.status !==
      'archived';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div
            className={`campaign-status campaign-${campaign.status}`}
          >
            {campaign.status}
          </div>

          <h1>
            {holidayCampaignName(campaign.name)}
          </h1>

          <p>
            {campaign.academicPeriod ||
              'No academic period specified'}
          </p>
        </div>

        <div className="inline campaign-primary-actions">
          {user?.role ===
            'admin' &&
            campaign.status ===
              'draft' && (
              <button
                className="success-button"
                type="button"
                onClick={
                  requestActivate
                }
              >
                <PlayCircle
                  size={17}
                />

                Activate campaign
              </button>
            )}

          {user?.role ===
            'admin' &&
            campaign.status ===
              'active' && (
              <button
                className="danger-button"
                type="button"
                onClick={
                  requestComplete
                }
              >
                <StopCircle
                  size={17}
                />

                Complete campaign
              </button>
            )}

          {user?.role ===
            'admin' &&
            campaign.status ===
              'completed' && (
              <button
                className="secondary-button"
                type="button"
                onClick={
                  requestArchive
                }
              >
                <Archive
                  size={17}
                />

                Archive campaign
              </button>
            )}

          {canEditSettings &&
            !showSettings && (
              <button
                className="secondary-button"
                type="button"
                onClick={
                  openSettings
                }
              >
                <Settings
                  size={17}
                />

                Edit settings
              </button>
            )}

          {![
            'completed',
            'archived'
          ].includes(
            campaign.status
          ) && (
            <Link
              className="primary-button"
              to={`/officer/new?campaignId=${campaign._id}`}
            >
              <Gift
                size={17}
              />

              Add wish
            </Link>
          )}

          <Link
            className="secondary-button"
            to={`/officer/wishes?campaignId=${campaign._id}`}
          >
            View wishes
          </Link>
          <CampaignTagDownload campaignId={campaign._id} campaignName={holidayCampaignName(campaign.name)} />
        </div>
      </div>

      {error && (
        <div className="alert">
          {error}
        </div>
      )}

      {success && (
        <div
          className="success-notice"
          role="status"
        >
          <span>
            {success}
          </span>
        </div>
      )}

      {isCurrentActive && (
        <div className="active-campaign-notice">
          <div>
            <strong>
              This is the active campaign.
            </strong>

            <span>
              Public QR reservations are tied to
              this campaign and its start/deadline
              schedule.
            </span>
          </div>
        </div>
      )}

      {campaign.status ===
        'draft' && (
        <div className="campaign-info-notice">
          <strong>
            Draft campaign
          </strong>

          <span>
            Continue adding and checking wishes,
            but donors cannot reserve them until
            an admin activates this campaign.
          </span>
        </div>
      )}

      <div className="stats-grid">
        <Stat
          label="Individual wishes"
          value={
            stats.total
          }
        />

        <Stat
          label="Waiting"
          value={
            stats.available
          }
        />

        <Stat
          label="Gift on the way"
          value={
            stats.reserved
          }
        />

        <Stat
          label="Granted"
          value={
            stats.granted
          }
        />
      </div>

      <div className="panel campaign-summary-panel">
        <div className="panel-head">
          <div>
            <h2>
              Campaign summary
            </h2>

            <p>
              {stats.completionRate}%
              of recorded individual wishes have
              been granted.
            </p>
          </div>
        </div>

        <div className="summary-strip">
          <div>
            <small>
              Start
            </small>

            <strong>
              {formatDateTime(
                campaign.startDate
              )}
            </strong>
          </div>

          <div>
            <small>
              Final deadline
            </small>

            <strong>
              {formatDateTime(
                campaign.deadline
              )}
            </strong>
          </div>

          <div>
            <small>
              Partner foundations
            </small>

            <strong>
              {foundations.length}
            </strong>
          </div>

          <div>
            <small>
              Completion rate
            </small>

            <strong>
              {stats.completionRate}%
            </strong>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>
              Foundation breakdown
            </h2>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  Partner foundation
                </th>

                <th>
                  Total
                </th>

                <th>
                  Waiting
                </th>

                <th>
                  Reserved
                </th>

                <th>
                  Granted
                </th>

                <th>
                  Hidden
                </th>
              </tr>
            </thead>

            <tbody>
              {foundations.map(
                (row) => (
                  <tr
                    key={
                      row.name
                    }
                  >
                    <td>
                      <strong>
                        {row.name}
                      </strong>
                    </td>

                    <td>
                      {row.total}
                    </td>

                    <td>
                      {row.available}
                    </td>

                    <td>
                      {row.reserved}
                    </td>

                    <td>
                      {row.granted}
                    </td>

                    <td>
                      {row.paused}
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>

          {!foundations.length && (
            <div className="empty">
              No wishes have been added
              to this campaign yet.
            </div>
          )}
        </div>
      </div>

      <div className="panel shared-campaign-panel">
        <div className="panel-head">
          <div>
            <h2>Shared Wishlists</h2>
            <p>Collective wishlists are listed separately from individual wishes.</p>
          </div>
          <Link to="/officer/shared-wishlists" className="text-button">Manage shared wishlists</Link>
        </div>
        {sharedError ? <p role="alert">{sharedError}</p> : sharedWishlists === null ? <p role="status">Loading shared wishlists...</p> : sharedWishlists.length ? (
          <ul className="shared-campaign-list">
            {sharedWishlists.map(wishlist => (
              <li className="shared-campaign-item" key={wishlist._id}>
                <div className="shared-campaign-name">
                  <Link to={`/officer/shared-wishlists/${wishlist._id}`}>{wishlist.name}</Link>
                  <span>Shared Wishlist</span>
                </div>
                <span className={`shared-campaign-status shared-campaign-status-${wishlist.status}`}>
                  {wishlist.status === 'published' ? 'Published' : wishlist.status === 'archived' ? 'Archived' : 'Draft'}
                </span>
                <Link className="secondary-button shared-campaign-action" to={`/officer/shared-wishlists/${wishlist._id}`}>View wishlist</Link>
              </li>
            ))}
          </ul>
        ) : <p className="shared-campaign-empty">No shared wishlists have been added to this campaign yet.</p>}
      </div>

      {canEditSettings &&
        showSettings && (
          <div className="panel campaign-settings-panel">
            <div className="campaign-settings-head">
              <div>
                <h2>
                  Campaign settings
                </h2>

                <p>
                  Update the campaign information below.
                </p>
              </div>

              <button
                type="button"
                className="ghost-button campaign-settings-close"
                onClick={
                  cancelSettings
                }
                disabled={
                  saving
                }
              >
                <X
                  size={17}
                />

                Close
              </button>
            </div>

            {settingsMessage && (
              <div
                className={
                  settingsMessage ===
                  'No changes were made.'
                    ? 'alert'
                    : 'success-notice'
                }
                role="status"
                style={{
                  marginBottom:
                    '18px'
                }}
              >
                <span>
                  {settingsMessage}
                </span>
              </div>
            )}

            <form
              className="campaign-settings-form"
              onSubmit={
                save
              }
            >
              <label className="campaign-settings-field campaign-settings-full">
                <span>
                  Campaign name
                </span>

                <input
                  type="text"
                  name="name"
                  value={
                    form.name
                  }
                  onChange={
                    update
                  }
                  required
                />
              </label>

              <label className="campaign-settings-field campaign-settings-full">
                <span>
                  Academic period
                </span>

                <input
                  type="text"
                  name="academicPeriod"
                  value={
                    form.academicPeriod
                  }
                  onChange={
                    update
                  }
                  placeholder="e.g. 1st Semester"
                />
              </label>

              <label className="campaign-settings-field">
                <span>
                  Start date and time
                </span>

                <input
                  type="datetime-local"
                  name="startDate"
                  value={
                    form.startDate
                  }
                  onChange={
                    update
                  }
                  required
                />
              </label>

              <label className="campaign-settings-field">
                <span>
                  Final drop-off deadline
                </span>

                <input
                  type="datetime-local"
                  name="deadline"
                  value={
                    form.deadline
                  }
                  onChange={
                    update
                  }
                  required
                />
              </label>

              <label className="campaign-settings-field campaign-settings-full">
                <span>
                  Description
                </span>

                <textarea
                  rows="4"
                  name="description"
                  value={
                    form.description
                  }
                  onChange={
                    update
                  }
                  placeholder="Add a short description for this campaign."
                />
              </label>

              <div className="campaign-settings-full campaign-settings-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={
                    cancelSettings
                  }
                  disabled={
                    saving
                  }
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    saving
                  }
                >
                  <Save
                    size={17}
                  />

                  {saving
                    ? 'Saving…'
                    : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        )}

      <ConfirmModal
        open={
          Boolean(
            confirmAction
          )
        }
        title={
          confirmAction?.title
        }
        message={
          confirmAction?.message
        }
        confirmLabel={
          confirmAction?.confirmLabel
        }
        tone={
          confirmAction?.tone
        }
        busy={
          actionBusy
        }
        onCancel={() =>
          !actionBusy &&
          setConfirmAction(
            null
          )
        }
        onConfirm={
          runConfirmedAction
        }
      />
    </div>
  );
}

function Stat({
  label,
  value
}) {
  return (
    <div className="stat-card">
      <div>
        <span>
          {label}
        </span>

        <strong>
          {value || 0}
        </strong>
      </div>
    </div>
  );
}

function toLocalInput(
  value
) {
  const date =
    new Date(
      value
    );

  const pad = (
    number
  ) =>
    String(
      number
    ).padStart(
      2,
      '0'
    );

  return `${date.getFullYear()}-${pad(
    date.getMonth() + 1
  )}-${pad(
    date.getDate()
  )}T${pad(
    date.getHours()
  )}:${pad(
    date.getMinutes()
  )}`;
}

function formatDateTime(
  value
) {
  return new Date(
    value
  ).toLocaleString(
    'en-PH',
    {
      dateStyle:
        'medium',

      timeStyle:
        'short'
    }
  );
}
