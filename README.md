# Flexit Nordic BACnet for Homey Pro

Community Homey Pro app for direct, local control and monitoring of a Flexit Nordic CL3 ventilation unit over BACnet/IP. It does not require a cloud account or an external bridge.

> This project is not affiliated with or endorsed by Flexit or Athom. It targets the BACnet object map used by the Flexit Nordic CL3; compatibility with other Flexit models is not guaranteed.

## Supported device

- Flexit Nordic CL3 with BACnet/IP enabled
- Homey Pro running Homey OS 5.0.0 or newer
- Homey and the ventilation unit on a LAN where BACnet UDP traffic and discovery are allowed

The app uses UDP port `47808` by default. Reserving the ventilation unit's IP address in DHCP is recommended.

## Features

- Automatic BACnet discovery during pairing
- Ventilation programs: Away, Home, High, Cooker Hood, and Fireplace
- Supply, extract, exhaust, and outdoor temperatures
- Supply and extract fan speeds
- Selectable Supply Fan or Extract Fan percentage as the Homey tile status indicator
- Flow trigger, condition, and action cards for ventilation programs
- Device Timeline entries showing program actions and whether the source was a Homey Flow, Homey device control, or an external Flexit-side change; Homey commands request an immediate confirmation poll and repeated selection of the current program is recorded too
- Connection-loss hysteresis, BACnet client recovery, and automatic reconnection after LAN, Wi-Fi, or power interruptions
- Persistent app diagnostics with status, changes, and technical log views

Homey supports one status indicator per device. Both fan values remain visible together in the device's sensor view, but only one can be selected for the tile.

## Installation

This is a custom app and is not currently distributed through the Homey App Store.

```sh
git clone https://github.com/Adamko23/homey-flexit-nordic-bacnet.git
cd homey-flexit-nordic-bacnet
npm ci
homey app install
```

Install the [Homey CLI](https://apps.developer.homey.app/the-basics/getting-started) and sign in before running the final command. Updating without `--clean` preserves paired devices and Flow references.

## Pairing

1. Enable BACnet/IP on the Flexit unit.
2. Make sure Homey and Flexit can exchange UDP broadcast and unicast traffic on the local network.
3. In Homey, add a device from **Flexit Nordic BACnet**.
4. Select the discovered unit.
5. If the unit's address changes later, update it in the device's Advanced Settings and reserve it in DHCP.

## Development

```sh
npm ci
npm test
npm run lint
homey app validate --level debug
```

The TypeScript source is compiled by the Homey CLI. Tests cover reconnect hysteresis, BACnet client recovery, Timeline events, diagnostics, and tile indicator capabilities.

## Privacy

BACnet communication stays on the local network. Diagnostic history is stored in the Homey app settings and may contain the device name, local IP address, connection errors, and program changes.

## License

[GNU General Public License v3.0](LICENSE)
