"use client";
import React, { useState, useEffect } from "react";

// TypeScript declarations for Web Bluetooth API
declare global {
  interface Navigator {
    bluetooth: Bluetooth;
  }
  
  interface Bluetooth {
    requestDevice(options: RequestDeviceOptions): Promise<BluetoothDevice>;
  }
  
  interface RequestDeviceOptions {
    filters?: BluetoothLEScanFilter[];
    optionalServices?: BluetoothServiceUUID[];
  }
  
  interface BluetoothLEScanFilter {
    namePrefix?: string;
    name?: string;
    services?: BluetoothServiceUUID[];
  }
  
  type BluetoothServiceUUID = string;
  
  interface BluetoothDevice {
    gatt?: BluetoothRemoteGATTServer;
    name?: string;
  }
  
  interface BluetoothRemoteGATTServer {
    connect(): Promise<BluetoothRemoteGATTServer>;
    getPrimaryService(service: BluetoothServiceUUID): Promise<BluetoothRemoteGATTService>;
  }
  
  interface BluetoothRemoteGATTService {
    getCharacteristic(characteristic: BluetoothServiceUUID): Promise<BluetoothRemoteGATTCharacteristic>;
  }
  
  interface BluetoothRemoteGATTCharacteristic extends EventTarget {
    value?: DataView;
    startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  }
}

export default function EspMessages() {
  const [wifiMessages, setWifiMessages] = useState<string[]>([]);
  const [bleMessages, setBleMessages] = useState<string[]>([]);
  const [bleDevice, setBleDevice] = useState<BluetoothDevice | null>(null);
  const [isBluetoothSupported, setIsBluetoothSupported] = useState<boolean>(false);
  const [bluetoothStatus, setBluetoothStatus] = useState<string>("");

  // Check Bluetooth support on component mount
  useEffect(() => {
    const checkBluetooth = () => {
      const isHttps = window.location.protocol === 'https:' || window.location.hostname === 'localhost';
      const hasNavigator = typeof navigator !== 'undefined';
      const hasBluetooth = hasNavigator && 'bluetooth' in navigator;
      
      let status = "";
      
      if (!hasNavigator) {
        status = "Navigator not available";
      } else if (!isHttps) {
        status = `Not HTTPS (current: ${window.location.protocol}//${window.location.host})`;
      } else if (!hasBluetooth) {
        status = "Web Bluetooth API not available in this browser";
      } else {
        status = "Web Bluetooth should be available";
      }
      
      setIsBluetoothSupported(hasBluetooth && isHttps);
      setBluetoothStatus(status);
    };
    
    checkBluetooth();
  }, []);

  // 🔹 Poll ESP32 over Wi-Fi (HTTP endpoint serving latest message)
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        // Change to your ESP32's IP or mDNS name:
        const res = await fetch("http://192.168.4.1/message"); 
        if (res.ok) {
          const text = await res.text();
          setWifiMessages((prev) => [...prev, text]);
        }
      } catch (err) {
        console.error("WiFi fetch error", err);
      }
    }, 5000); // poll every 5s
    return () => clearInterval(interval);
  }, []);

  // 🔹 Connect to ESP32 over Bluetooth (user-initiated)
  const connectBluetooth = async () => {
    try {
      // Check if Web Bluetooth is supported
      if (!navigator.bluetooth) {
        alert("Web Bluetooth API is not supported in this browser. Please use Chrome, Edge, or Opera and ensure the page is served over HTTPS.");
        return;
      }

      // Change filters/services to your ESP32 GATT service UUID:
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "ESP32" }],
        optionalServices: ["0000ffe0-0000-1000-8000-00805f9b34fb"], // example service UUID
      });
      setBleDevice(device);

      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(
        "0000ffe0-0000-1000-8000-00805f9b34fb"
      );
      const characteristic = await service.getCharacteristic(
        "0000ffe1-0000-1000-8000-00805f9b34fb"
      ); // RX characteristic

      // Subscribe to notifications:
      await characteristic.startNotifications();
      characteristic.addEventListener("characteristicvaluechanged", (event) => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic)
          .value!;
        const decoder = new TextDecoder("utf-8");
        const text = decoder.decode(value);
        setBleMessages((prev) => [...prev, text]);
      });
    } catch (err: any) {
      console.error("Bluetooth error", err);
      
      if (err.name === "NotFoundError") {
        if (err.message.includes("globally disabled")) {
          alert("Web Bluetooth is globally disabled. Please enable it in your browser settings and reload the page.");
        } else {
          alert("No Bluetooth device found. Make sure your ESP32 is discoverable and try again.");
        }
      } else if (err.name === "NotAllowedError") {
        alert("Bluetooth permission denied. Please allow Bluetooth access and try again.");
      } else if (err.name === "SecurityError") {
        alert("Bluetooth access blocked due to security policy. Make sure you're on HTTPS and try again.");
      } else {
        alert(`Bluetooth error: ${err.message}`);
      }
    }
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-2">ESP32 Messages</h2>

      <div className="mb-4">
        <button
          onClick={connectBluetooth}
          disabled={!isBluetoothSupported}
          className={`px-4 py-2 text-white rounded ${
            isBluetoothSupported 
              ? "bg-blue-600 hover:bg-blue-700" 
              : "bg-gray-400 cursor-not-allowed"
          }`}
        >
          {isBluetoothSupported ? "Connect Bluetooth" : "Bluetooth Not Available"}
        </button>
        
        <div className="mt-2 text-sm">
          <p><strong>Status:</strong> {bluetoothStatus}</p>
          <p><strong>Browser:</strong> {navigator.userAgent.includes('OPR') ? 'Opera' : navigator.userAgent.includes('Chrome') ? 'Chrome' : 'Other'}</p>
          <p><strong>URL:</strong> {window.location.protocol}//{window.location.host}</p>
        </div>
        
        {!isBluetoothSupported && (
          <div className="text-sm text-red-600 mt-2 p-3 bg-red-50 rounded border">
            <p className="font-semibold mb-2">Web Bluetooth is disabled. To enable it:</p>
            
            <div className="mb-3">
              <p className="font-medium">For Opera:</p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Type <code className="bg-gray-200 px-1 rounded">opera://flags</code> in the address bar</li>
                <li>Search for "Experimental Web Platform features" and enable it</li>
                <li>OR search for "Web Bluetooth" and enable it</li>
                <li>Restart Opera</li>
              </ol>
            </div>
            
            <div className="mb-3">
              <p className="font-medium">For Chrome:</p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Type <code className="bg-gray-200 px-1 rounded">chrome://flags</code> in the address bar</li>
                <li>Search for "Experimental Web Platform features" and enable it</li>
                <li>Restart Chrome</li>
              </ol>
            </div>
            
            <div className="mb-3">
              <p className="font-medium">Check site permissions:</p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Click the lock/info icon in the address bar</li>
                <li>Look for Bluetooth permissions and allow them</li>
                <li>Reload the page</li>
              </ol>
            </div>
            
            <p className="text-xs mt-2 text-gray-600">
              Note: Make sure you're on HTTPS (or localhost for development)
            </p>
          </div>
        )}
        
        {bleDevice && (
          <p className="text-sm text-green-600 mt-2">
            Connected to: {bleDevice.name || "Unknown Device"}
          </p>
        )}
      </div>

      <div className="mb-4">
        <h3 className="font-semibold">Wi-Fi Messages:</h3>
        <ul className="list-disc list-inside">
          {wifiMessages.map((msg, i) => (
            <li key={i}>{msg}</li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="font-semibold">Bluetooth Messages:</h3>
        <ul className="list-disc list-inside">
          {bleMessages.map((msg, i) => (
            <li key={i}>{msg}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
