import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { drawCalendar, panelSize, parseHex } from './drawing.js';

const UPDATE_DEBOUNCE_MS = 40;
const FADE_MS = 200;

export default class DotYearExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._started = false;
        this._area = null;
        this._state = null;
        this._updateSource = 0;
        this._midnightSource = 0;
        this._raiseSource = 0;
        this._sleepSub = 0;
        this._startupId = 0;
        this._monitorsId = 0;
        this._overviewIds = [];
        this._groupId = 0;
        this._lastDayKey = '';

        this._settingsId = this._settings.connect('changed',
            () => this._onSettingChanged());

        if (Main.layoutManager._startingUp) {
            this._startupId = Main.layoutManager.connect('startup-complete', () => {
                Main.layoutManager.disconnect(this._startupId);
                this._startupId = 0;
                this._start();
            });
        } else {
            this._start();
        }
    }

    disable() {
        if (this._startupId) {
            Main.layoutManager.disconnect(this._startupId);
            this._startupId = 0;
        }
        this._stop();

        if (this._settingsId) {
            this._settings.disconnect(this._settingsId);
            this._settingsId = 0;
        }
        this._settings = null;
        this._state = null;
    }

    // ---- lifecycle -------------------------------------------------------

    _start() {
        this._started = true;

        this._monitorsId = Main.layoutManager.connect('monitors-changed',
            () => this._onMonitorsChanged());

        this._overviewIds = [
            Main.overview.connect('showing', () => this._fadeTo(0)),
            Main.overview.connect('hiding', () => this._fadeTo(255)),
        ];

        // Keep our actor above the wallpaper actors, which Shell may
        // re-create (wallpaper change, slideshow, monitor change).
        this._groupId = Main.layoutManager._backgroundGroup.connect('child-added',
            (_g, child) => {
                if (child !== this._area)
                    this._queueRaise();
            });

        // Resume from suspend: GLib timeouts use a monotonic clock that does
        // not advance while suspended, so re-check the date on wake-up.
        this._sleepSub = Gio.DBus.system.signal_subscribe(
            'org.freedesktop.login1',
            'org.freedesktop.login1.Manager',
            'PrepareForSleep',
            '/org/freedesktop/login1',
            null,
            Gio.DBusSignalFlags.NONE,
            (_c, _s, _p, _i, _n, params) => {
                const [sleeping] = params.deepUnpack();
                if (!sleeping)
                    this._onDayMaybeChanged();
            });

        this._createWidget();
    }

    _stop() {
        if (!this._started)
            return;
        this._started = false;

        this._destroyWidget();

        if (this._monitorsId) {
            Main.layoutManager.disconnect(this._monitorsId);
            this._monitorsId = 0;
        }
        for (const id of this._overviewIds)
            Main.overview.disconnect(id);
        this._overviewIds = [];

        if (this._groupId) {
            Main.layoutManager._backgroundGroup.disconnect(this._groupId);
            this._groupId = 0;
        }
        if (this._sleepSub) {
            Gio.DBus.system.signal_unsubscribe(this._sleepSub);
            this._sleepSub = 0;
        }
        this._clearSource('_updateSource');
        this._clearSource('_midnightSource');
        this._clearSource('_raiseSource');
    }

    _clearSource(name) {
        if (this[name]) {
            GLib.Source.remove(this[name]);
            this[name] = 0;
        }
    }

    // ---- widget ----------------------------------------------------------

    _createWidget() {
        if (this._area)
            return;

        this._area = new St.DrawingArea({
            name: 'dotyear-widget',
            reactive: false,       // never intercept pointer input
            can_focus: false,
            track_hover: false,
            opacity: Main.overview.visible ? 0 : 255,
        });
        this._area.connect('repaint', area => this._repaint(area));
        Main.layoutManager._backgroundGroup.add_child(this._area);

        this._refreshState();
        this._applyGeometry();
        this._area.queue_repaint();
        this._scheduleMidnight();
    }

    _destroyWidget() {
        this._clearSource('_midnightSource');
        this._clearSource('_updateSource');
        this._clearSource('_raiseSource');
        if (this._area) {
            this._area.remove_all_transitions();
            this._area.destroy();
            this._area = null;
        }
    }

    _repaint(area) {
        if (!this._state)
            return;
        const cr = area.get_context();
        drawCalendar(cr, this._state);
        cr.$dispose();
    }

    // Read settings + current date into a plain object; the repaint handler
    // never touches GSettings, so repaints stay cheap.
    _refreshState() {
        const st = this._settings;
        const now = GLib.DateTime.new_now_local();
        this._state = {
            scale: st.get_double('size-scale'),
            dotRgb: parseHex(st.get_string('dot-color'), [1, 1, 1]),
            dotAlpha: st.get_int('dot-opacity') / 255,
            bgRgb: parseHex(st.get_string('bg-color'), [0, 0, 0]),
            bgAlpha: st.get_int('bg-opacity') / 255,
            radius: st.get_int('bg-radius'),
            borderOn: st.get_boolean('border-enabled'),
            borderRgb: parseHex(st.get_string('border-color'), [1, 1, 1]),
            borderAlpha: st.get_int('border-opacity') / 255,
            borderWidth: st.get_int('border-width'),
            year: now.get_year(),
            month: now.get_month(),
            day: now.get_day_of_month(),
        };
        this._lastDayKey = `${this._state.year}-${this._state.month}-${this._state.day}`;
    }

    _applyGeometry() {
        const mon = Main.layoutManager.primaryMonitor;
        if (!this._area || !mon || !this._state)
            return;

        const [w, h] = panelSize(this._state.scale);
        const cx = mon.x + clamp01(this._settings.get_double('position-x')) * mon.width;
        const cy = mon.y + clamp01(this._settings.get_double('position-y')) * mon.height;
        const x = Math.round(w <= mon.width
            ? Math.min(Math.max(cx - w / 2, mon.x), mon.x + mon.width - w)
            : mon.x + (mon.width - w) / 2);
        const y = Math.round(h <= mon.height
            ? Math.min(Math.max(cy - h / 2, mon.y), mon.y + mon.height - h)
            : mon.y + (mon.height - h) / 2);

        this._area.set_size(w, h);
        this._area.set_position(x, y);
    }

    _fadeTo(opacity) {
        if (!this._area)
            return;
        this._area.ease({
            opacity,
            duration: FADE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    // ---- events ----------------------------------------------------------

    _onSettingChanged() {
        if (!this._started)
            return;
        if (!this._area || this._updateSource)
            return;
        // Coalesce slider drags into a single redraw.
        this._updateSource = GLib.timeout_add(GLib.PRIORITY_DEFAULT,
            UPDATE_DEBOUNCE_MS, () => {
                this._updateSource = 0;
                if (this._area) {
                    this._refreshState();
                    this._applyGeometry();
                    this._area.queue_repaint();
                }
                return GLib.SOURCE_REMOVE;
            });
    }

    _onMonitorsChanged() {
        this._applyGeometry();
        this._queueRaise();
    }

    _queueRaise() {
        if (this._raiseSource || !this._area)
            return;
        this._raiseSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._raiseSource = 0;
            const group = Main.layoutManager._backgroundGroup;
            if (this._area && group.get_last_child() !== this._area)
                group.set_child_above_sibling(this._area, null);
            return GLib.SOURCE_REMOVE;
        });
    }

    _onDayMaybeChanged() {
        if (!this._area)
            return;
        const now = GLib.DateTime.new_now_local();
        const key = `${now.get_year()}-${now.get_month()}-${now.get_day_of_month()}`;
        if (key !== this._lastDayKey) {
            this._refreshState();
            this._area.queue_repaint();
        }
        this._scheduleMidnight();
    }

    // One timer per day, aimed just after local midnight (no polling).
    _scheduleMidnight() {
        this._clearSource('_midnightSource');
        if (!this._area)
            return;

        const now = GLib.DateTime.new_now_local();
        const next = now.add_days(1);
        const midnight = GLib.DateTime.new_local(
            next.get_year(), next.get_month(), next.get_day_of_month(), 0, 0, 1);

        let secs = midnight ? Math.ceil(midnight.difference(now) / 1000000) : 3600;
        secs = Math.min(Math.max(secs, 1), 86400);

        this._midnightSource = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            secs, () => {
                this._midnightSource = 0;
                this._onDayMaybeChanged();
                return GLib.SOURCE_REMOVE;
            });
    }
}

function clamp01(v) {
    return Math.min(Math.max(v, 0), 1);
}
