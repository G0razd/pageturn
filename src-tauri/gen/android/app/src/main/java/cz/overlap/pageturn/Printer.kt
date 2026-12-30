package cz.overlap.pageturn

import android.app.Activity
import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient

class Printer(private val activity: Activity) {
  private var page: WebView? = null

  @JavascriptInterface
  fun print(html: String, title: String) {
    activity.runOnUiThread {
      page = WebView(activity).apply {
        webViewClient = object : WebViewClient() {
          override fun onPageFinished(view: WebView, url: String) {
            val service = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            service.print(title, view.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
          }
        }
        loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
      }
    }
  }
}
