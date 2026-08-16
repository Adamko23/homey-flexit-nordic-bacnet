import Homey from 'homey';
// @ts-ignore - node-bacnet doesn't have TypeScript types
import * as bacnet from 'node-bacnet';

class FlexitDriver extends Homey.Driver {

  async onInit(): Promise<void> {
    this.log('FlexitDriver has been initialized');
  }

  async onPair(session: Homey.Driver.PairSession): Promise<void> {
    this.log('Pairing session started');

    session.setHandler('list_devices', async () => {
      this.log('list_devices handler called');

      // Start BACnet discovery
      const devices: any[] = [];

      return new Promise((resolve) => {
        let client: any;

        try {
          client = new bacnet.default({ apduTimeout: 6000, port: 47808 });
        } catch (err) {
          this.error('Failed to create BACnet client:', err);
          resolve([]);
          return;
        }

        client.on('iAm', (msg: any) => {
          this.log('Received iAm response:', msg);
          const address = msg.header?.sender?.address || msg.address;
          const bacnetDeviceId = msg.payload?.deviceId || 0;

          // Check if we already have this device
          const exists = devices.some(d => d.settings.address === address);
          if (!exists && address) {
            devices.push({
              name: `Flexit Nordic (${address})`,
              data: {
                id: 'flexit_' + address.replace(/\./g, '_'),
              },
              settings: {
                address: address,
                port: 47808,
                deviceId: bacnetDeviceId,
              },
            });
          }
        });

        client.on('error', (err: any) => {
          this.error('BACnet client error:', err);
        });

        // Send WhoIs broadcast
        try {
          client.whoIs();
          this.log('WhoIs broadcast sent');
        } catch (err) {
          this.error('WhoIs failed:', err);
          try { client.close(); } catch { /* ignore */ }
          resolve([]);
          return;
        }

        // Wait 5 seconds for responses, then return results
        setTimeout(() => {
          this.log('Discovery complete, found', devices.length, 'devices');
          try { client.close(); } catch { /* ignore */ }
          resolve(devices);
        }, 5000);
      });
    });
  }

  async onPairListDevices(): Promise<any[]> {
    // This is called for list_devices template, but we use custom view
    return [];
  }
}

module.exports = FlexitDriver;
