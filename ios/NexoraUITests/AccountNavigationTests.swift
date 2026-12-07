import XCTest

final class AccountNavigationTests: XCTestCase {
    func testSignedOutNavigation() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.textFields["Usuário ou e-mail"].waitForExistence(timeout:15))
        XCTAssertEqual(app.webViews.count, 0)
        app.segmentedControls.buttons["Criar conta"].tap()
        XCTAssertTrue(app.textFields["Nome de exibição"].exists)
        app.segmentedControls.buttons["Entrar"].tap()
        app.buttons["Esqueci minha senha"].tap()
        XCTAssertTrue(app.textFields["E-mail da conta"].waitForExistence(timeout:5))
    }
}
