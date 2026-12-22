import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { isLeapYear } from './drawing.js';

const REPO_URL = 'https://github.com/mhdalik/dotyear';

const APPEARANCE_KEYS = [
    'dot-color', 'dot-opacity', 'bg-color', 'bg-opacity', 'bg-radius',
    'border-enabled', 'border-color', 'border-opacity', 'border-width',
    'size-scale', 'position-x', 'position-y',
];

function toHex(rgba) {
    const c = v => Math.round(Math.min(Math.max(v, 0), 1) * 255)
        .toString(16).padStart(2, '0');
    return `#${c(rgba.red)}${c(rgba.green)}${c(rgba.blue)}`;
}

export default class DotYearPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;           // keep alive while window lives
        const handlers = [];                   // [object, id] pairs to disconnect

        const page = new Adw.PreferencesPage({
            title: 'DotYear',
            icon_name: 'x-office-calendar-symbolic',
        });
        window.add(page);
        window.set_default_size(560, 760);

        // ---- Header: reset --------------------------------------------------
        const main = new Adw.PreferencesGroup({
            title: 'DotYear',
            description: 'Dot-matrix year calendar',
        });
        page.add(main);

        const resetBtn = new Gtk.Button({ label: 'Reset', valign: Gtk.Align.CENTER });
        resetBtn.add_css_class('destructive-action');
        resetBtn.connect('clicked', () => {
            for (const key of APPEARANCE_KEYS)
                settings.reset(key);
        });
        main.set_header_suffix(resetBtn);

        // ---- Helpers --------------------------------------------------------
        // Per-row "reset to default" button; only active when the value differs.
        const addResetButton = (row, key) => {
            const btn = new Gtk.Button({
                icon_name: 'edit-undo-symbolic',
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Reset to default',
            });
            btn.add_css_class('flat');
            const update = () => btn.set_sensitive(
                !settings.get_value(key).equal(settings.get_default_value(key)));
            update();
            btn.connect('clicked', () => settings.reset(key));
            handlers.push([settings, settings.connect(`changed::${key}`, update)]);
            row.add_suffix(btn);
        };

        const addColor = (group, title, key) => {
            const row = new Adw.ActionRow({ title });
            const dialog = new Gtk.ColorDialog({ title, with_alpha: false });
            const button = new Gtk.ColorDialogButton({ dialog, valign: Gtk.Align.CENTER });

            const load = () => {
                const rgba = new Gdk.RGBA();
                if (rgba.parse(settings.get_string(key)))
                    button.set_rgba(rgba);
            };
            load();

            button.connect('notify::rgba', () => {
                const hex = toHex(button.get_rgba());
                if (hex !== settings.get_string(key))
                    settings.set_string(key, hex);
            });
            handlers.push([settings, settings.connect(`changed::${key}`, () => {
                if (toHex(button.get_rgba()) !== settings.get_string(key))
                    load();
            })]);

            row.add_suffix(button);
            addResetButton(row, key);
            row.set_activatable_widget(button);
            group.add(row);
            return row;
        };

        const addSlider = (group, { title, key, min, max, step, integer, digits = 2 }) => {
            const read = () => integer ? settings.get_int(key) : settings.get_double(key);
            const fmt = v => integer ? String(Math.round(v)) : v.toFixed(digits);

            const row = new Adw.ActionRow({ title });
            const adj = new Gtk.Adjustment({
                lower: min,
                upper: max,
                step_increment: step,
                page_increment: step * 10,
                value: read(),
            });
            const scale = new Gtk.Scale({
                orientation: Gtk.Orientation.HORIZONTAL,
                adjustment: adj,
                draw_value: false,
                hexpand: true,
                valign: Gtk.Align.CENTER,
                width_request: 240,
            });
            const label = new Gtk.Label({
                label: fmt(read()),
                width_chars: 5,
                xalign: 1,
            });
            label.add_css_class('dim-label');
            label.add_css_class('numeric');

            let syncing = false;
            adj.connect('value-changed', () => {
                if (syncing)
                    return;
                const raw = adj.get_value();
                const v = integer ? Math.round(raw) : Math.round(raw * 100) / 100;
                label.set_label(fmt(v));
                if (v === read())
                    return;
                if (integer)
                    settings.set_int(key, v);
                else
                    settings.set_double(key, v);
            });
            handlers.push([settings, settings.connect(`changed::${key}`, () => {
                const v = read();
                label.set_label(fmt(v));
                if (Math.abs(adj.get_value() - v) > 1e-9) {
                    syncing = true;
                    adj.set_value(v);
                    syncing = false;
                }
            })]);

            // Tick mark at the default value.
            scale.add_mark(settings.get_default_value(key).unpack(), Gtk.PositionType.BOTTOM, null);

            row.add_suffix(scale);
            row.add_suffix(label);
            addResetButton(row, key);
            group.add(row);
            return row;
        };

        // ---- Dots -----------------------------------------------------------
        const dots = new Adw.PreferencesGroup({ title: 'Dots' });
        page.add(dots);
        addColor(dots, 'Dot Color', 'dot-color');
        addSlider(dots, { title: 'Dot Opacity', key: 'dot-opacity', min: 20, max: 255, step: 1, integer: true });

        // ---- Background -----------------------------------------------------
        const bg = new Adw.PreferencesGroup({ title: 'Background' });
        page.add(bg);
        addColor(bg, 'BG Color', 'bg-color');
        addSlider(bg, { title: 'BG Opacity', key: 'bg-opacity', min: 0, max: 255, step: 1, integer: true });
        addSlider(bg, { title: 'BG Corner Radius', key: 'bg-radius', min: 0, max: 60, step: 1, integer: true });

        // ---- Border ---------------------------------------------------------
        const border = new Adw.PreferencesGroup({ title: 'Border' });
        page.add(border);
        const borderSwitch = new Adw.SwitchRow({
            title: 'Show Border',
            subtitle: 'Thin outline around the background panel',
        });
        settings.bind('border-enabled', borderSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        border.add(borderSwitch);
        const borderRows = [
            addColor(border, 'Border Color', 'border-color'),
            addSlider(border, { title: 'Border Opacity', key: 'border-opacity', min: 0, max: 255, step: 1, integer: true }),
            addSlider(border, { title: 'Border Width', key: 'border-width', min: 1, max: 4, step: 1, integer: true }),
        ];
        for (const row of borderRows)
            borderSwitch.bind_property('active', row, 'sensitive', GObject.BindingFlags.SYNC_CREATE);

        // ---- Layout ---------------------------------------------------------
        const layout = new Adw.PreferencesGroup({ title: 'Size and Position' });
        page.add(layout);
        addSlider(layout, { title: 'Size Scale', key: 'size-scale', min: 0.3, max: 3.0, step: 0.05 });
        addSlider(layout, { title: 'Position X', key: 'position-x', min: 0, max: 1, step: 0.01 });
        addSlider(layout, { title: 'Position Y', key: 'position-y', min: 0, max: 1, step: 0.01 });

        // ---- Status ---------------------------------------------------------
        const info = new Adw.PreferencesGroup();
        page.add(info);

        const statusRow = new Adw.ActionRow({ title: '' });
        info.add(statusRow);

        const updateStatus = () => {
            const now = GLib.DateTime.new_now_local();
            const year = now.get_year();
            const doy = now.get_day_of_year();
            const total = isLeapYear(year) ? 366 : 365;
            const pct = ((doy / total) * 100).toFixed(1);
            statusRow.set_title(GLib.markup_escape_text(
                `${now.format('%A, %-d %B %Y')}  \u2022  Day ${doy} / ${total}  \u2022  ${pct}% of ${year}`,
                -1));
        };
        updateStatus();
        const statusTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
            updateStatus();
            return GLib.SOURCE_CONTINUE;
        });

        const linkRow = new Adw.ActionRow({ title: 'Source code' });
        linkRow.add_suffix(new Gtk.LinkButton({
            label: 'GitHub: github.com/mhdalik/dotyear',
            uri: REPO_URL,
            valign: Gtk.Align.CENTER,
        }));
        info.add(linkRow);

        // ---- Cleanup --------------------------------------------------------
        window.connect('close-request', () => {
            GLib.Source.remove(statusTimer);
            for (const [obj, id] of handlers)
                obj.disconnect(id);
            handlers.length = 0;
            window._settings = null;
            return false;
        });
    }
}
