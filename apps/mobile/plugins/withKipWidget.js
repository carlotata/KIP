const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const WIDGET_NAME = 'KipWidgetProvider';

function getPackageName(config) {
  return (config.android && config.android.package) || 'app.kip.pathfinder';
}

function writeFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function kotlinSource(packageName) {
  return `package ${packageName}.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import ${packageName}.R

/**
 * KIP home-screen widget. Two taps:
 * - Start Trip: opens KIP on the Timer page and starts a trip.
 * - Open Map: opens KIP on the Map page.
 */
class ${WIDGET_NAME} : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (appWidgetId in appWidgetIds) {
      appWidgetManager.updateAppWidget(appWidgetId, buildViews(context))
    }
  }

  private fun buildViews(context: Context): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.kip_widget)
    views.setOnClickPendingIntent(
      R.id.kip_widget_start_trip,
      launchIntent(context, Uri.parse("kip://record?autostart=1"), 101)
    )
    views.setOnClickPendingIntent(
      R.id.kip_widget_open_map,
      launchIntent(context, Uri.parse("kip://"), 102)
    )
    return views
  }

  private fun launchIntent(context: Context, uri: Uri, requestCode: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, uri).apply {
      setPackage(context.packageName)
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP
      )
    }
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
`;
}

const WIDGET_LAYOUT = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/kip_widget_bg"
    android:orientation="vertical"
    android:padding="14dp">

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="KIP"
        android:textColor="#0B6E4F"
        android:textSize="16sp"
        android:textStyle="bold"
        android:letterSpacing="0.08" />

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="1dp"
        android:text="Offline maps and trips"
        android:textColor="#4B5C54"
        android:textSize="11sp" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/kip_widget_start_trip"
            android:layout_width="0dp"
            android:layout_height="44dp"
            android:layout_weight="1"
            android:background="@drawable/kip_widget_btn_primary"
            android:gravity="center"
            android:text="Start Trip"
            android:textColor="#FFFFFF"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/kip_widget_open_map"
            android:layout_width="0dp"
            android:layout_height="44dp"
            android:layout_marginStart="8dp"
            android:layout_weight="1"
            android:background="@drawable/kip_widget_btn_secondary"
            android:gravity="center"
            android:text="Open Map"
            android:textColor="#0B6E4F"
            android:textSize="13sp"
            android:textStyle="bold" />
    </LinearLayout>
</LinearLayout>
`;

const WIDGET_INFO = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:initialLayout="@layout/kip_widget"
    android:minWidth="180dp"
    android:minHeight="110dp"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="0"
    android:widgetCategory="home_screen" />
`;

const DRAWABLE_BG = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#EEF1EA" />
    <stroke android:width="1.5dp" android:color="#0B6E4F" />
    <corners android:radius="22dp" />
</shape>
`;

const DRAWABLE_PRIMARY = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#0B6E4F" />
    <corners android:radius="14dp" />
</shape>
`;

const DRAWABLE_SECONDARY = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#F7F9F4" />
    <stroke android:width="1dp" android:color="#0B6E4F" />
    <corners android:radius="14dp" />
</shape>
`;

function withKipWidget(config) {
  // 1. Register the AppWidgetProvider in AndroidManifest.
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    if (!manifest.application || manifest.application.length === 0) {
      manifest.application = [{}];
    }
    const application = manifest.application[0];
    const receiverName = `${getPackageName(modConfig)}.widget.${WIDGET_NAME}`;
    const receivers = application.receiver || [];
    if (!receivers.some((r) => r.$ && r.$['android:name'] === receiverName)) {
      receivers.push({
        $: {
          'android:name': receiverName,
          'android:exported': 'true',
          'android:label': 'KIP Quick Actions',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/kip_widget_info',
            },
          },
        ],
      });
    }
    application.receiver = receivers;
    return modConfig;
  });

  // 2. Write the Kotlin provider and Android resources after prebuild creates
  // the android project. Files live in the generated android/ folder, so this
  // runs on every prebuild and survives --clean.
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const root = modConfig.modRequest.platformProjectRoot;
      const packageName = getPackageName(modConfig);
      const widgetDir = path.join(
        root,
        'app',
        'src',
        'main',
        'java',
        ...packageName.split('.'),
        'widget',
      );
      const resDir = path.join(root, 'app', 'src', 'main', 'res');

      writeFile(path.join(widgetDir, `${WIDGET_NAME}.kt`), kotlinSource(packageName));
      writeFile(path.join(resDir, 'layout', 'kip_widget.xml'), WIDGET_LAYOUT);
      writeFile(path.join(resDir, 'xml', 'kip_widget_info.xml'), WIDGET_INFO);
      writeFile(path.join(resDir, 'drawable', 'kip_widget_bg.xml'), DRAWABLE_BG);
      writeFile(path.join(resDir, 'drawable', 'kip_widget_btn_primary.xml'), DRAWABLE_PRIMARY);
      writeFile(
        path.join(resDir, 'drawable', 'kip_widget_btn_secondary.xml'),
        DRAWABLE_SECONDARY,
      );
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withKipWidget;
