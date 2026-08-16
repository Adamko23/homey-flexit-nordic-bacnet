"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const homey_1 = __importDefault(require("homey"));
// @ts-ignore - node-bacnet doesn't have TypeScript types
const bacnet = __importStar(require("node-bacnet"));
class FlexitDriver extends homey_1.default.Driver {
    async onInit() {
        this.log('FlexitDriver has been initialized');
    }
    async onPair(session) {
        this.log('Pairing session started');
        session.setHandler('list_devices', async () => {
            this.log('list_devices handler called');
            // Start BACnet discovery
            const devices = [];
            return new Promise((resolve) => {
                let client;
                try {
                    client = new bacnet.default({ apduTimeout: 6000, port: 47808 });
                }
                catch (err) {
                    this.error('Failed to create BACnet client:', err);
                    resolve([]);
                    return;
                }
                client.on('iAm', (msg) => {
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
                client.on('error', (err) => {
                    this.error('BACnet client error:', err);
                });
                // Send WhoIs broadcast
                try {
                    client.whoIs();
                    this.log('WhoIs broadcast sent');
                }
                catch (err) {
                    this.error('WhoIs failed:', err);
                    try {
                        client.close();
                    }
                    catch { /* ignore */ }
                    resolve([]);
                    return;
                }
                // Wait 5 seconds for responses, then return results
                setTimeout(() => {
                    this.log('Discovery complete, found', devices.length, 'devices');
                    try {
                        client.close();
                    }
                    catch { /* ignore */ }
                    resolve(devices);
                }, 5000);
            });
        });
    }
    async onPairListDevices() {
        // This is called for list_devices template, but we use custom view
        return [];
    }
}
module.exports = FlexitDriver;
